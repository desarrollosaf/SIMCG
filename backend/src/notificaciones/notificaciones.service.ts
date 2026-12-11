import { RegistroAuditoriaService } from '../auditoria/registro-auditoria.service';
import { TIPO_NOTIFICACION } from '../auditoria/tipos';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/sequelize';
import { randomUUID } from 'crypto';
import { Op } from 'sequelize';
import { ArchivoSubido } from '../common/archivo-subido';
import { tipoImagenPorFirma } from '../common/imagen-firma';
import { Declaracion } from '../database/models/declaracion.model';
import { ServidorPublico } from '../database/models/servidor-publico.model';
import { TIPO_MOV_CONCLUSION } from '../database/models/tipo-movimiento-mcg.model';
import { User } from '../database/models/user.model';
import { CorreoService } from '../documentos/correo.service';
import { escaparHtml } from '../common/texto';
import { esCorreoPrueba } from '../common/servidores-prueba';
import { PlantillasService } from '../documentos/plantillas.service';
import {
  DestinatariosDto,
  EnviarNotificacionDto,
} from './dto/notificaciones.dto';

export const MAX_IMAGEN_BYTES = 5 * 1024 * 1024;
export const TAMANO_LOTE = 10;
const ENVIOS_GUARDADOS = 20;
const MAX_ERRORES_VISIBLES = 20;
const CID_IMAGEN = 'imagen-notificacion';
const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface Destinatario {
  correo: string;
  nombre: string;
}

export interface ResumenDestinatarios {
  /** Quienes recibirán el correo. */
  total: number;
  /** Se omiten: su última declaración es la conclusión. */
  omitidosConclusion: number;
}

export interface EstadoEnvio {
  id: string;
  estado: 'enviando' | 'terminado';
  encabezado: string;
  total: number;
  enviados: number;
  fallidos: number;
  /** Correos que fallaron (los primeros). */
  errores: string[];
  /** Mensaje del primer fallo, para mostrarlo en pantalla. */
  motivo: string | null;
  inicio: string;
  fin: string | null;
}

interface ImagenAdjunta {
  content: Buffer;
  mime: string;
  extension: string;
}

@Injectable()
export class NotificacionesService {
  private readonly logger = new Logger(NotificacionesService.name);
  private readonly envios = new Map<string, EstadoEnvio>();

  constructor(
    @InjectModel(User) private readonly userModel: typeof User,
    @InjectModel(Declaracion, 'declaranet')
    private readonly declaracionModel: typeof Declaracion,
    private readonly correo: CorreoService,
    private readonly plantillas: PlantillasService,
    private readonly config: ConfigService,
    private readonly registroAuditoria: RegistroAuditoriaService,
  ) {}

  /** Usuarios con correo de la dependencia (y dirección) y los omitidos por conclusión. */
  private async buscar(filtro: DestinatariosDto): Promise<{
    destinatarios: Destinatario[];
    omitidosConclusion: number;
  }> {
    const servidorWhere: Record<string, number> = {
      tipoDependenciaId: filtro.dependencia,
    };
    if (filtro.direccion) servidorWhere.tipoDireccionId = filtro.direccion;

    const usuarios = await this.userModel.findAll({
      attributes: ['id', 'email', 'servidorPublicoId'],
      where: { email: { [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: '' }] } },
      include: [
        {
          model: ServidorPublico,
          as: 'servidor',
          required: true,
          attributes: ['id', 'nombre', 'primerApellido', 'segundoApellido'],
          where: servidorWhere,
        },
      ],
      order: [['id', 'ASC']],
    });

    const ultimo = await this.ultimoMovimiento(
      usuarios.map((u) => u.servidorPublicoId),
    );

    const vistos = new Set<string>();
    const destinatarios: Destinatario[] = [];
    let omitidosConclusion = 0;
    for (const usuario of usuarios) {
      const correo = (usuario.email ?? '').trim();
      if (!CORREO_VALIDO.test(correo)) continue;
      // Un correo de prueba no recibe ni cuenta en los omitidos.
      if (esCorreoPrueba(correo)) continue;
      if (ultimo.get(usuario.servidorPublicoId) === TIPO_MOV_CONCLUSION) {
        omitidosConclusion++;
        continue;
      }
      const clave = correo.toLowerCase();
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      const s = usuario.servidor;
      destinatarios.push({
        correo,
        nombre: [s.nombre, s.primerApellido, s.segundoApellido]
          .filter(Boolean)
          .join(' ')
          .toUpperCase(),
      });
    }
    return { destinatarios, omitidosConclusion };
  }

  /** Tipo de movimiento de la última declaración de cada servidor (sin declaraciones: no aparece). */
  private async ultimoMovimiento(
    servidorIds: number[],
  ): Promise<Map<number, number>> {
    const ultimo = new Map<number, number>();
    for (let i = 0; i < servidorIds.length; i += 1000) {
      const filas = await this.declaracionModel.findAll({
        attributes: ['servidorPublicoId', 'tipoMovimientoId'],
        where: { servidorPublicoId: servidorIds.slice(i, i + 1000) },
        order: [
          ['createdAt', 'DESC'],
          ['id', 'DESC'],
        ],
        raw: true,
      });
      for (const fila of filas) {
        if (!ultimo.has(fila.servidorPublicoId)) {
          ultimo.set(fila.servidorPublicoId, Number(fila.tipoMovimientoId));
        }
      }
    }
    return ultimo;
  }

  async resumen(filtro: DestinatariosDto): Promise<ResumenDestinatarios> {
    const { destinatarios, omitidosConclusion } = await this.buscar(filtro);
    return {
      total: destinatarios.length,
      omitidosConclusion,
    };
  }

  /** Valida y arranca el envío en segundo plano; responde de inmediato con el estado. */
  async enviar(
    dto: EnviarNotificacionDto,
    imagen: ArchivoSubido | undefined,
    actorId: number,
  ): Promise<EstadoEnvio> {
    let adjunto: ImagenAdjunta | null = null;
    if (imagen) {
      if (imagen.buffer.length > MAX_IMAGEN_BYTES) {
        throw new PayloadTooLargeException(
          'La imagen no puede pesar más de 5 MB',
        );
      }
      const tipo = tipoImagenPorFirma(imagen.buffer);
      if (!tipo) {
        throw new UnprocessableEntityException(
          'La imagen debe ser PNG, JPG o GIF',
        );
      }
      adjunto = { content: imagen.buffer, ...tipo };
    }

    if ([...this.envios.values()].some((e) => e.estado === 'enviando')) {
      throw new ConflictException(
        'Ya hay un envío de notificaciones en proceso. Espera a que termine.',
      );
    }

    const { destinatarios } = await this.buscar(dto);
    if (destinatarios.length === 0) {
      throw new UnprocessableEntityException(
        'No hay destinatarios con correo para ese filtro',
      );
    }

    const envio: EstadoEnvio = {
      id: randomUUID(),
      estado: 'enviando',
      encabezado: dto.encabezado,
      total: destinatarios.length,
      enviados: 0,
      fallidos: 0,
      errores: [],
      motivo: null,
      inicio: new Date().toISOString(),
      fin: null,
    };
    this.envios.set(envio.id, envio);
    while (this.envios.size > ENVIOS_GUARDADOS) {
      const primero = this.envios.keys().next().value as string;
      this.envios.delete(primero);
    }
    this.logger.log(
      `Notificación "${dto.encabezado}" iniciada por el usuario ${actorId}: ${envio.total} destinatarios`,
    );

    void this.procesar(envio, destinatarios, dto, adjunto, actorId);
    return { ...envio, errores: [] };
  }

  estado(id: string): EstadoEnvio {
    const envio = this.envios.get(id);
    if (!envio) throw new NotFoundException('El envío no existe');
    return { ...envio, errores: [...envio.errores] };
  }

  private async procesar(
    envio: EstadoEnvio,
    destinatarios: Destinatario[],
    dto: EnviarNotificacionDto,
    adjunto: ImagenAdjunta | null,
    actorId: number,
  ): Promise<void> {
    try {
      for (let i = 0; i < destinatarios.length; i += TAMANO_LOTE) {
        const lote = destinatarios.slice(i, i + TAMANO_LOTE);
        const resultados = await Promise.allSettled(
          lote.map((d) =>
            this.correo.enviar({
              para: d.correo,
              asunto: dto.encabezado,
              html: this.html(d.nombre, dto, adjunto !== null),
              adjuntos: adjunto
                ? [
                    {
                      filename: `notificacion.${adjunto.extension}`,
                      content: adjunto.content,
                      contentType: adjunto.mime,
                      cid: CID_IMAGEN,
                    },
                  ]
                : undefined,
            }),
          ),
        );
        resultados.forEach((r, j) => {
          // Un resultado simulado (envíos apagados) no salió a nadie: cuenta como fallido.
          if (r.status === 'fulfilled' && !r.value?.simulado) {
            envio.enviados++;
            return;
          }
          envio.fallidos++;
          if (envio.errores.length < MAX_ERRORES_VISIBLES) {
            envio.errores.push(lote[j].correo);
          }
          const motivo =
            r.status === 'rejected'
              ? r.reason instanceof Error
                ? r.reason.message
                : ''
              : 'No se pudo enviar el correo: el envío de correos no está activado en el sistema. Contacta al administrador.';
          envio.motivo ??= motivo || 'No se pudo enviar el correo.';
          this.logger.warn(`No se pudo enviar a ${lote[j].correo}: ${motivo}`);
        });
      }
    } catch (error) {
      this.logger.error(
        `El envío ${envio.id} se interrumpió: ${error instanceof Error ? error.message : ''}`,
      );
      envio.fallidos = envio.total - envio.enviados;
      envio.motivo ??= 'El envío se interrumpió.';
    } finally {
      envio.estado = 'terminado';
      envio.fin = new Date().toISOString();
      await this.registroAuditoria.registrar({
        evento: 'notification_sent',
        tipo: TIPO_NOTIFICACION,
        auditableId: 0,
        usuarioId: actorId,
        nuevos: {
          encabezado: envio.encabezado,
          total: envio.total,
          enviados: envio.enviados,
          fallidos: envio.fallidos,
        },
      });
      this.logger.log(
        `Notificación "${envio.encabezado}" (usuario ${actorId}) terminada: ${envio.enviados} enviados, ${envio.fallidos} fallidos`,
      );
    }
  }

  /** Cuerpo del correo; el mensaje se escapa y respeta los saltos de línea. */
  html(
    nombre: string,
    dto: Pick<EnviarNotificacionDto, 'encabezado' | 'mensaje'>,
    conImagen: boolean,
  ): string {
    const url = (this.config.get<string>('DECLARANET_LOGIN_URL') ?? '').trim();
    const urlValida = /^https?:\/\//i.test(url);
    if (!urlValida) {
      this.logger.warn(
        'DECLARANET_LOGIN_URL no está configurada: el correo sale sin botón',
      );
    }
    return this.plantillas.renderizar('notificacion', {
      encabezado: dto.encabezado,
      nombre,
      mensajeHtml: escaparHtml(dto.mensaje).replace(/\r?\n/g, '<br />'),
      imagenHtml: conImagen
        ? `<p style="text-align:center;margin:0 0 24px;"><img src="cid:${CID_IMAGEN}" alt="" style="max-width:100%;height:auto;" /></p>`
        : '',
      botonHtml: urlValida
        ? `<p style="text-align:center;margin:32px 0 0;"><a href="${escaparHtml(url)}" style="display:inline-block;background:#960048;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 28px;border-radius:6px;">Empieza ahora</a></p>`
        : '',
    });
  }
}
