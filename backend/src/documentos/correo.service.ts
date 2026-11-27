import {
  Injectable,
  Logger,
  ServiceUnavailableException,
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

export interface ResultadoEnvio {
  /** true: ENVIOS_HABILITADOS está apagado y no salió nada a nadie. */
  simulado: boolean;
  /** true: con envíos apagados, el correo quedó en el buzón local de pruebas (Mailpit). */
  capturado?: boolean;
}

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
      throw new ServiceUnavailableException('El correo no está configurado');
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
      });
    }
    return this.captura;
  }

  /** habilitados: salen al destinatario real; capturados: con envíos apagados van a Mailpit. */
  modo(): { habilitados: boolean; capturados: boolean } {
    const habilitados = enviosHabilitados(this.config);
    const captura = (
      this.config.get<string>('CORREO_CAPTURA_HOST') ?? ''
    ).trim();
    return { habilitados, capturados: !habilitados && captura !== '' };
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
      return { simulado: true, capturado: false };
    }
    const transporte = this.obtenerTransporte();
    const info = (await transporte.sendMail({
      from: this.config.get<string>('MAIL_FROM') || undefined,
      to: mensaje.para,
      subject: mensaje.asunto,
      html: mensaje.html,
      attachments: mensaje.adjuntos,
    })) as { messageId?: string };
    this.logger.log(`Correo enviado (${info.messageId ?? 's/id'})`);
    return { simulado: false, capturado: false };
  }
}
