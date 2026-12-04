import { FilaReporte } from '../../core/services/fila-reporte';
import { EstadoVisual } from '../ag-grid/estado-celda';
import { subAdscripcion } from '../utils/adscripcion';
import { formatearFecha } from '../utils/fecha';
import { filtrarPorPalabras, ordenarPorValor, pajarEnCache } from '../utils/texto';

export type ClaveOrden = 'nombre' | 'envio' | 'estatus';

export interface Orden {
  clave: ClaveOrden;
  direccion: 'asc' | 'desc';
}

/** Nombre completo; el reporte de preventivos lo muestra en mayúsculas y el de omisos tal cual. */
export function nombreFila(f: FilaReporte, mayusculas = false): string {
  const nombre = [f.nombre, f.primerApellido, f.segundoApellido]
    .filter((p): p is string => !!p && p.trim() !== '')
    .join(' ');
  return mayusculas ? nombre.toUpperCase() : nombre;
}

export function textoFila(valor: string | null | undefined, mayusculas = false): string {
  const texto = valor ?? '';
  return mayusculas ? texto.toUpperCase() : texto;
}

/** Debajo de la dependencia: «Dirección · Departamento» y, en otra línea, el cargo. */
export function adscripcionSecundaria(f: FilaReporte, mayusculas = false): string {
  const texto = subAdscripcion(f.direccion, f.departamento, f.cargo);
  return mayusculas ? texto.toUpperCase() : texto;
}

/** Tipo de movimiento y su fecha: «Inicial · 12 mar 2026». */
export function movimientoFila(f: FilaReporte): string {
  return [f.tipoMovimiento, formatearFecha(f.fechaDeclaracion)].filter(Boolean).join(' · ');
}

/** Columna «Envío»: «Enviada el 29 nov 2021» o «Sin envío». */
export function envioFila(f: FilaReporte): string {
  const fecha = formatearFecha(f.fechaEnvio);
  return f.fechaEnvio ? `Enviada el ${fecha || f.fechaEnvio}` : 'Sin envío';
}

/** Detalle de las tarjetas móviles: dependencia, cargo, movimiento y envío. */
export function detalleTarjetaReporte(f: FilaReporte, mayusculas = false): string {
  return [
    textoFila(f.dependencia, mayusculas),
    textoFila(f.cargo, mayusculas),
    movimientoFila(f),
    envioFila(f),
  ]
    .filter(Boolean)
    .join(' · ');
}

/** Etiqueta de color del estado del servidor público. */
export function estatusVisual(f: FilaReporte): EstadoVisual {
  const estatus = (f.estatus ?? '').toUpperCase();
  if (estatus.includes('OMISO')) return { texto: f.estatus, tono: 'error' };
  if (estatus.includes('EXTEMPORANEO')) return { texto: f.estatus, tono: 'aviso' };
  if (estatus.includes('EN TIEMPO')) return { texto: f.estatus, tono: 'ok' };
  return { texto: f.estatus, tono: 'neutro' };
}

// Texto de búsqueda de cada fila, calculado una sola vez: con ~20 mil filas (padrón)
// normalizar en cada tecla se nota.
const pajarDeFila = pajarEnCache<FilaReporte>((f) =>
  [
    nombreFila(f),
    f.curp,
    f.cargo,
    f.dependencia,
    f.direccion,
    f.departamento,
    movimientoFila(f),
    f.fechaDeclaracion,
    envioFila(f),
    f.fechaEnvio,
    f.estatus,
  ].join(' '),
);

/** Búsqueda en el navegador sobre las columnas visibles (como el buscador de DataTables). */
export function filtrarFilas<T extends FilaReporte>(filas: T[], texto: string): T[] {
  return filtrarPorPalabras(filas, texto, pajarDeFila);
}

function valorOrden(f: FilaReporte, clave: ClaveOrden): string {
  switch (clave) {
    case 'nombre':
      return nombreFila(f);
    case 'envio':
      return f.fechaEnvio ?? '';
    case 'estatus':
      return f.estatus;
  }
}

export function ordenarFilas<T extends FilaReporte>(filas: T[], orden: Orden | null): T[] {
  if (!orden) return filas;
  return ordenarPorValor(filas, orden.direccion, (f) => valorOrden(f, orden.clave));
}

/** Texto completo de la adscripción (al pasar el cursor sobre la dependencia). */
export function adscripcionCompleta(f: FilaReporte, mayusculas = false): string {
  const texto = [f.dependencia, f.direccion, f.departamento].filter((p) => !!p).join(' · ');
  return mayusculas ? texto.toUpperCase() : texto;
}
