import { BadGatewayException, Injectable, Logger } from '@nestjs/common';

/**
 * Cada cliente OAuth2 de Declaranet tiene su propio token en caché. El sistema
 * viejo compartía un solo token entre el de comprobantes y el de aclaraciones,
 * así que un documento podía pedirse con las credenciales del otro.
 */
export type ClienteDeclaranet = 'fiscal' | 'aclaracion';

interface TokenEnCache {
  token: string;
  /** Instante (ms) a partir del cual ya no se reutiliza. */
  venceEn: number;
}

// Se renueva un minuto antes de que expire, como hacía el viejo en el fiscal.
export const MARGEN_EXPIRACION_MS = 60_000;
export const TIMEOUT_DECLARANET_MS = 30_000;
// Si Declaranet no manda expires_in se asume una hora (el mínimo seguro).
const VIGENCIA_POR_OMISION_S = 3600;

const MENSAJE_NO_DISPONIBLE =
  'No se pudo consultar el documento en Declaranet. Intenta de nuevo más tarde.';

/** Credenciales del cliente desde el entorno; nunca van en el código. */
function credenciales(cliente: ClienteDeclaranet) {
  const sufijo = cliente === 'aclaracion' ? '_ACL' : '';
  return {
    clientId: process.env[`DECLARANET_CLIENT_ID${sufijo}`] ?? '',
    clientSecret: process.env[`DECLARANET_CLIENT_SECRET${sufijo}`] ?? '',
    // El usuario es el mismo para los dos clientes.
    username: process.env.DECLARANET_USERNAME ?? '',
    password: process.env.DECLARANET_PASSWORD ?? '',
  };
}

const baseUrl = (): string =>
  (process.env.DECLARANET_API_URL ?? '').replace(/\/+$/, '');

/** Cliente HTTP de la API de Declaranet: OAuth2 (password) y descarga de PDF. */
@Injectable()
export class DeclaranetService {
  private readonly logger = new Logger(DeclaranetService.name);
  private readonly tokens = new Map<ClienteDeclaranet, TokenEnCache>();

  /** PDF de un comprobante fiscal (documento_sats.id). */
  documentoFiscal(documentoSatId: number): Promise<Buffer> {
    return this.descargar('fiscal', `/api/get_file/${documentoSatId}`);
  }

  /** PDF de la aclaración de un comprobante fiscal (aclaraciones.id). */
  documentoAclaracion(aclaracionId: number): Promise<Buffer> {
    return this.descargar(
      'aclaracion',
      `/api/get_file/aclaracion/${aclaracionId}`,
    );
  }

  /** Olvida el token (por ejemplo si Declaranet lo rechazó). */
  olvidarToken(cliente: ClienteDeclaranet): void {
    this.tokens.delete(cliente);
  }

  private async descargar(
    cliente: ClienteDeclaranet,
    ruta: string,
  ): Promise<Buffer> {
    let respuesta = await this.pedir(cliente, ruta);
    // Token revocado antes de tiempo: se pide uno nuevo una sola vez.
    if (respuesta.status === 401) {
      this.olvidarToken(cliente);
      respuesta = await this.pedir(cliente, ruta);
    }
    if (!respuesta.ok) {
      this.logger.warn(`Declaranet respondió ${respuesta.status} en ${ruta}`);
      throw new BadGatewayException(
        respuesta.status === 404
          ? 'Declaranet no tiene el documento solicitado.'
          : MENSAJE_NO_DISPONIBLE,
      );
    }
    return Buffer.from(await respuesta.arrayBuffer());
  }

  private async pedir(
    cliente: ClienteDeclaranet,
    ruta: string,
  ): Promise<Response> {
    const token = await this.token(cliente);
    try {
      return await fetch(`${baseUrl()}${ruta}`, {
        headers: {
          Accept: 'application/pdf',
          Authorization: `Bearer ${token}`,
        },
        signal: AbortSignal.timeout(TIMEOUT_DECLARANET_MS),
      });
    } catch (error) {
      this.logger.warn(`Sin respuesta de Declaranet: ${this.causa(error)}`);
      throw new BadGatewayException(MENSAJE_NO_DISPONIBLE);
    }
  }

  private async token(cliente: ClienteDeclaranet): Promise<string> {
    const guardado = this.tokens.get(cliente);
    if (guardado && guardado.venceEn > Date.now()) return guardado.token;

    const datos = credenciales(cliente);
    if (!baseUrl() || !datos.clientId || !datos.clientSecret) {
      this.logger.error(
        `Faltan variables DECLARANET_* para el cliente ${cliente}`,
      );
      throw new BadGatewayException(
        'La conexión con Declaranet no está configurada. Avisa al administrador.',
      );
    }

    let respuesta: Response;
    try {
      respuesta = await fetch(`${baseUrl()}/oauth/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'password',
          client_id: datos.clientId,
          client_secret: datos.clientSecret,
          username: datos.username,
          password: datos.password,
          scope: 'read',
        }),
        signal: AbortSignal.timeout(TIMEOUT_DECLARANET_MS),
      });
    } catch (error) {
      this.logger.warn(`Sin respuesta de Declaranet: ${this.causa(error)}`);
      throw new BadGatewayException(MENSAJE_NO_DISPONIBLE);
    }
    if (!respuesta.ok) {
      this.logger.warn(`Declaranet rechazó el token (${respuesta.status})`);
      throw new BadGatewayException(
        'Declaranet rechazó las credenciales de acceso. Avisa al administrador.',
      );
    }

    const cuerpo = (await respuesta.json().catch(() => null)) as {
      access_token?: unknown;
      expires_in?: unknown;
    } | null;
    if (!cuerpo || typeof cuerpo.access_token !== 'string') {
      throw new BadGatewayException(
        'Declaranet no entregó el token de acceso.',
      );
    }
    const vigenciaS =
      typeof cuerpo.expires_in === 'number' && cuerpo.expires_in > 0
        ? cuerpo.expires_in
        : VIGENCIA_POR_OMISION_S;
    this.tokens.set(cliente, {
      token: cuerpo.access_token,
      venceEn: Date.now() + vigenciaS * 1000 - MARGEN_EXPIRACION_MS,
    });
    return cuerpo.access_token;
  }

  // Solo el tipo de error: el mensaje podría incluir la URL o datos de la petición.
  private causa(error: unknown): string {
    return error instanceof Error ? error.name : 'desconocido';
  }
}
