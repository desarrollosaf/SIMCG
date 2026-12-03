import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Audit } from '../database/models/audit.model';
import { contextoActual } from './contexto-auditoria';
import { EventoNuevo, TIPO_USUARIO } from './tipos';

export interface EntradaRegistro {
  evento: EventoNuevo;
  /** Clase del registro afectado (ver tipos.ts). */
  tipo: string;
  auditableId: number;
  /** Quien hace el movimiento; si no se da, el de la petición en curso. */
  usuarioId?: number | null;
  anteriores?: Record<string, unknown>;
  nuevos?: Record<string, unknown>;
}

const aJson = (valores: Record<string, unknown> | undefined): string =>
  valores && Object.keys(valores).length ? JSON.stringify(valores) : '[]';

/**
 * Escribe en `audits` los movimientos que no son altas, ediciones o borrados de
 * registros: inicios de sesión, accesos y roles, actas, oficios y notificaciones.
 * Nunca rompe la operación que se está registrando.
 */
@Injectable()
export class RegistroAuditoriaService {
  private readonly logger = new Logger(RegistroAuditoriaService.name);

  constructor(@InjectModel(Audit) private readonly auditModel: typeof Audit) {}

  async registrar(entrada: EntradaRegistro): Promise<void> {
    try {
      const contexto = contextoActual();
      const usuarioId = entrada.usuarioId ?? contexto?.usuarioId ?? null;
      await this.auditModel.create({
        userType: usuarioId ? TIPO_USUARIO : null,
        userId: usuarioId,
        event: entrada.evento,
        auditableType: entrada.tipo,
        auditableId: entrada.auditableId,
        oldValues: aJson(entrada.anteriores),
        newValues: aJson(entrada.nuevos),
        url: contexto?.url ?? null,
        ipAddress: contexto?.ip ?? null,
        userAgent: contexto?.userAgent ?? null,
      });
    } catch (error) {
      this.logger.error(
        `No se pudo registrar en audits (${entrada.evento}): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
