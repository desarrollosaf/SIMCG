// Mismos nombres de clase que guardaba el sistema viejo (Laravel); la barra se arma
// con su código para no depender de cómo se escriba el carácter de escape.
const BARRA = String.fromCharCode(92);

export const TIPO_USUARIO = `App${BARRA}User`;
export const TIPO_SERVIDOR = `App${BARRA}ServidorPublico`;
export const TIPO_DECLARACION = `App${BARRA}Declaracion`;
// Tipos propios de SIMCG (el sistema viejo no los conoce ni los usa).
export const TIPO_LIBRO = `App${BARRA}Libro`;
export const TIPO_NOTIFICACION = `App${BARRA}Notificacion`;

/** Eventos heredados del sistema viejo (owen-it). */
export type EventoHeredado = 'created' | 'updated' | 'deleted';

/** Eventos que registra SIMCG además de los heredados. */
export const EVENTOS_NUEVOS = [
  'login',
  'login_failed',
  'access_granted',
  'access_revoked',
  'role_changed',
  'acta_uploaded',
  'oficio_generated',
  'notification_sent',
] as const;
export type EventoNuevo = (typeof EVENTOS_NUEVOS)[number];

export type EventoAuditoria = EventoHeredado | EventoNuevo;

/** Tipo de acción que se filtra en la pantalla -> eventos que incluye. */
export const ACCIONES_FILTRO = {
  cambios: ['updated'],
  altas: ['created'],
  bajas: ['deleted'],
  sesiones: ['login', 'login_failed'],
  accesos: ['access_granted', 'access_revoked', 'role_changed'],
  documentos: ['acta_uploaded', 'oficio_generated', 'notification_sent'],
} as const satisfies Record<string, readonly EventoAuditoria[]>;
export type AccionFiltro = keyof typeof ACCIONES_FILTRO;
export const NOMBRES_ACCION_FILTRO = Object.keys(
  ACCIONES_FILTRO,
) as AccionFiltro[];
