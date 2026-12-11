import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

export interface AdjuntoCorreo {
  filename: string;
  /** Contenido o ruta del archivo. */
  content?: Buffer | string;
  path?: string;
  contentType?: string;
  /** Si se indica, la imagen se embebe y se referencia con `cid:<cid>`. */
  cid?: string;
}

export interface MensajeCorreo {
  para: string | string[];
  asunto: string;
  html: string;
  adjuntos?: AdjuntoCorreo[];
}

interface SentInfo {
  messageId?: string;
  accepted?: unknown[];
  rejected?: unknown[];
  response?: string;
}

export interface ResultadoEnvio {
  /** true: solo con envíos apagados y captura local; no salió a nadie. */
  simulado: boolean;
  /** true: con envíos apagados, el correo quedó en el buzón local de pruebas (Mailpit). */
  capturado?: boolean;
}

const TIEMPO_CONEXION_MS = 15_000;
const TIEMPO_SOCKET_MS = 30_000;
const CODIGOS_SIN_CONEXION = [
  'ECONNECTION',
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'ESOCKET',
  'EDNS',
  'ENOTFOUND',
  'EAI_AGAIN',
  'EHOSTUNREACH',
  'ENETUNREACH',
];

/** Solo el valor «true» enciende los envíos; ausente o cualquier otro = apagado. */
export const enviosHabilitados = (config: ConfigService): boolean =>
  (config.get<string>('ENVIOS_HABILITADOS') ?? '').trim().toLowerCase() ===
  'true';

@Injectable()
export class CorreoService {
  private readonly logger = new Logger(CorreoService.name);
  private transporte: Transporter | null = null;
  private captura: Transporter | null = null;

  constructor(private readonly config: ConfigService) {}

  private obtenerTransporte(): Transporter {
    const host = this.config.get<string>('MAIL_HOST');
    if (!host) {
      throw new ServiceUnavailableException(
        'No se pudo enviar el correo: el correo no está configurado en el sistema. Contacta al administrador.',
      );
    }
    if (!this.transporte) {
      const puerto = Number(this.config.get<string>('MAIL_PORT') || 587);
      const usuario = this.config.get<string>('MAIL_USER');
      const secure =
        (this.config.get<string>('MAIL_SECURE') ?? '').toLowerCase() === 'true';
      this.transporte = nodemailer.createTransport({
        host,
        port: puerto,
        secure,
        auth: usuario
          ? { user: usuario, pass: this.config.get<string>('MAIL_PASSWORD') }
          : undefined,
        connectionTimeout: TIEMPO_CONEXION_MS,
        greetingTimeout: TIEMPO_CONEXION_MS,
        socketTimeout: TIEMPO_SOCKET_MS,
      });
    }
    return this.transporte;
  }

  /** SMTP de captura (CORREO_CAPTURA_HOST=host:puerto, p. ej. mailpit:1025); solo con envíos apagados. */
  private obtenerCaptura(): Transporter | null {
    const valor = (this.config.get<string>('CORREO_CAPTURA_HOST') ?? '').trim();
    if (!valor) return null;
    if (!this.captura) {
      const [host, puerto] = valor.split(':');
      this.captura = nodemailer.createTransport({
        host,
        port: Number(puerto || 1025),
        secure: false,
        connectionTimeout: TIEMPO_CONEXION_MS,
        greetingTimeout: TIEMPO_CONEXION_MS,
        socketTimeout: TIEMPO_SOCKET_MS,
      });
    }
    return this.captura;
  }

  async enviar(mensaje: MensajeCorreo): Promise<ResultadoEnvio> {
    if (!enviosHabilitados(this.config)) {
      const para = ([] as string[]).concat(mensaje.para).join(', ');
      const adjuntos = (mensaje.adjuntos ?? []).map((a) => a.filename);
      const captura = this.obtenerCaptura();
      if (captura) {
        // Buzón local de pruebas (Mailpit): el correo se ve en su web y nunca sale a internet.
        await captura.sendMail({
          from: this.config.get<string>('MAIL_FROM') || 'simcg@pruebas.local',
          to: mensaje.para,
          subject: mensaje.asunto,
          html: mensaje.html,
          attachments: mensaje.adjuntos,
        });
        this.logger.warn(
          `[ENVIOS_HABILITADOS=false] Correo capturado en el buzón de pruebas. Para: ${para} | Asunto: ${mensaje.asunto}`,
        );
        return { simulado: true, capturado: true };
      }
      this.logger.warn(
        `[ENVIOS_HABILITADOS=false] Correo NO enviado. Para: ${para} | Asunto: ${mensaje.asunto} | Adjuntos: ${adjuntos.join(', ') || 'ninguno'}`,
      );
      throw new ServiceUnavailableException(
        'No se pudo enviar el correo: el envío de correos no está activado en el sistema. Contacta al administrador.',
      );
    }
    const transporte = this.obtenerTransporte();
    const destinatarios = ([] as string[]).concat(mensaje.para);
    let info: SentInfo;
    try {
      info = await transporte.sendMail({
        from: this.config.get<string>('MAIL_FROM') || undefined,
        to: mensaje.para,
        subject: mensaje.asunto,
        html: mensaje.html,
        attachments: mensaje.adjuntos,
      });
    } catch (error) {
      throw this.falloEnvio(error, destinatarios);
    }
    const aceptados = info?.accepted ?? [];
    const rechazados = info?.rejected ?? [];
    const normal = (x: unknown) =>
      (typeof x === 'string' ? x : '').trim().toLowerCase();
    const rechazadoDestino = destinatarios.some((d) =>
      rechazados.some((r) => normal(r) === normal(d)),
    );
    if (aceptados.length === 0 || rechazadoDestino) {
      this.logger.error(
        `El servidor de correo no aceptó el mensaje. Para: ${destinatarios.join(', ')} | aceptados: ${aceptados.length} | rechazados: ${rechazados.join(', ')} | respuesta: ${info?.response ?? ''}`,
      );
      throw new UnprocessableEntityException(
        'No se pudo enviar el correo: el servidor de correo rechazó al destinatario. Revisa que la dirección sea correcta.',
      );
    }
    this.logger.log(`Correo enviado (${info.messageId ?? 's/id'})`);
    return { simulado: false, capturado: false };
  }

  /** Registra el detalle técnico (sin contraseñas) y arma el error claro para la pantalla. */
  private falloEnvio(error: unknown, destinatarios: string[]): Error {
    const e = (error ?? {}) as {
      code?: string;
      responseCode?: number;
      response?: string;
      command?: string;
    };
    this.logger.error(
      `Falló el envío de correo. Para: ${destinatarios.join(', ')} | código: ${e.code ?? 's/c'} | comando: ${e.command ?? 's/c'} | respuesta SMTP: ${e.responseCode ?? ''} ${e.response ?? ''}`.trim(),
    );
    const codigo = e.code ?? '';
    if (codigo === 'EENVELOPE') {
      return new UnprocessableEntityException(
        'No se pudo enviar el correo: la dirección del destinatario no es válida o fue rechazada. Revísala e inténtalo de nuevo.',
      );
    }
    if (codigo === 'EAUTH') {
      return new BadGatewayException(
        'No se pudo enviar el correo: el usuario o la contraseña de la cuenta de correo del sistema no son válidos. Contacta al administrador.',
      );
    }
    if (CODIGOS_SIN_CONEXION.includes(codigo)) {
      return new BadGatewayException(
        'No se pudo enviar el correo: no hay conexión con el servidor de correo. Inténtalo más tarde o contacta al administrador.',
      );
    }
    return new BadGatewayException(
      'No se pudo enviar el correo. Inténtalo más tarde o contacta al administrador.',
    );
  }
}
