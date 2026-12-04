import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Audit } from '../database/models/audit.model';
import { filaAuditoria } from './fila-auditoria';
import { EventoNuevo } from './tipos';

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
      await this.auditModel.create(
        filaAuditoria({
          evento: entrada.evento,
          tipo: entrada.tipo,
          auditableId: entrada.auditableId,
          usuarioId: entrada.usuarioId,
          anteriores: entrada.anteriores,
          nuevos: entrada.nuevos,
        }),
      );
    } catch (error) {
      this.logger.error(
        `No se pudo registrar en audits (${entrada.evento}): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
