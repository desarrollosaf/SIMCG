import { contextoActual } from './contexto-auditoria';
import { TIPO_USUARIO } from './tipos';

type Valores = Record<string, unknown>;

interface DatosFila {
  evento: string;
  /** Clase del registro afectado (ver tipos.ts). */
  tipo: string;
  auditableId: number;
  /** Quien hace el movimiento; si no se da, el de la petición en curso. */
  usuarioId?: number | null;
  anteriores?: Valores;
  nuevos?: Valores;
}

// Formato de owen-it: "[]" cuando no hay valores.
const aJson = (valores: Valores | undefined): string =>
  valores && Object.keys(valores).length ? JSON.stringify(valores) : '[]';

/** Fila de `audits` con los datos del movimiento y los de la petición en curso. */
export function filaAuditoria(datos: DatosFila) {
  const contexto = contextoActual();
  const usuarioId = datos.usuarioId ?? contexto?.usuarioId ?? null;
  return {
    userType: usuarioId ? TIPO_USUARIO : null,
    userId: usuarioId,
    event: datos.evento,
    auditableType: datos.tipo,
    auditableId: datos.auditableId,
    oldValues: aJson(datos.anteriores),
    newValues: aJson(datos.nuevos),
    url: contexto?.url ?? null,
    ipAddress: contexto?.ip ?? null,
    userAgent: contexto?.userAgent ?? null,
  };
}
