import { CambioAuditado, FilaAuditoria } from '../../../core/services/movimientos-usuarios.service';
import { EstadoVisual } from '../../../shared/ag-grid/estado-celda';
import { formatearFecha } from '../../../shared/utils/fecha';

/** Acción registrada, en español y con el color de etiqueta del sistema. */
export function estadoEvento(evento: string): EstadoVisual {
  switch (evento) {
    case 'created':
      return { texto: 'Alta', tono: 'ok' };
    case 'updated':
      return { texto: 'Cambio', tono: 'info' };
    case 'deleted':
      return { texto: 'Baja', tono: 'error' };
    case 'login':
      return { texto: 'Inicio de sesión', tono: 'neutro' };
    case 'login_failed':
      return { texto: 'Sesión fallida', tono: 'aviso' };
    case 'access_granted':
      return { texto: 'Acceso otorgado', tono: 'ok' };
    case 'access_revoked':
      return { texto: 'Acceso retirado', tono: 'error' };
    case 'role_changed':
      return { texto: 'Cambio de rol', tono: 'info' };
    case 'acta_uploaded':
      return { texto: 'Acta de cierre', tono: 'neutro' };
    case 'oficio_generated':
      return { texto: 'Oficio', tono: 'neutro' };
    case 'notification_sent':
      return { texto: 'Notificación', tono: 'neutro' };
    default:
      return { texto: evento, tono: 'neutro' };
  }
}

export const estadoAccion = (fila: FilaAuditoria): EstadoVisual => estadoEvento(fila.evento);

/** «Ana Pérez cambió 2 datos de JUAN LÓPEZ GARCÍA»; sin frase, el usuario. */
export const fraseMovimiento = (fila: FilaAuditoria): string =>
  fila.frase || fila.usuario || 'Usuario desconocido';

/** «Nivel del cargo: 01-1 → 02-3», o «Cargo: AUDITOR» en altas y bajas. */
export function textoCambio(cambio: CambioAuditado): string {
  if (cambio.antes !== null && cambio.despues !== null) {
    return `${cambio.campo}: ${cambio.antes} → ${cambio.despues}`;
  }
  return `${cambio.campo}: ${cambio.despues ?? cambio.antes ?? ''}`;
}

/** Todos los cambios, un renglón por dato. */
export const textoCambios = (fila: FilaAuditoria): string =>
  fila.cambios.map(textoCambio).join('\n');

/** Fecha del movimiento en hora local: «18 nov 2026». */
export function fechaMovimiento(fila: FilaAuditoria): string {
  const fecha = fila.fecha ? new Date(fila.fecha) : null;
  if (!fecha || Number.isNaN(fecha.getTime())) return '';
  return formatearFecha(
    `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`,
  );
}

/** Hora local del movimiento: «18:23:06». */
export function horaMovimiento(fila: FilaAuditoria): string {
  const fecha = fila.fecha ? new Date(fila.fecha) : null;
  if (!fecha || Number.isNaN(fecha.getTime())) return '';
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${dos(fecha.getHours())}:${dos(fecha.getMinutes())}:${dos(fecha.getSeconds())}`;
}

/** El lugar siempre va con su IP: «SAF · 187.190.144.83». */
export const lugarConIp = (fila: FilaAuditoria): string =>
  fila.ip ? `${fila.lugar} · ${fila.ip}` : fila.lugar;
