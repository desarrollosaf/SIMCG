import { StreamableFile } from '@nestjs/common';
import * as path from 'path';
import { hoyMexico } from '../common/fechas';

export const TIPO_XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const CONTENT_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.tif': 'image/tiff',
  '.tiff': 'image/tiff',
  '.xlsx': TIPO_XLSX,
};

export function contentTypeDe(nombre: string): string {
  return (
    CONTENT_TYPES[path.extname(nombre).toLowerCase()] ??
    'application/octet-stream'
  );
}

/** Valor del encabezado Content-Disposition con filename y filename* (UTF-8). */
export function dispositionDe(
  nombre: string,
  tipo: 'attachment' | 'inline',
): string {
  const respaldo = nombre.replace(/[^\x20-\x7e]|["\\]/g, '_');
  return `${tipo}; filename="${respaldo}"; filename*=UTF-8''${encodeURIComponent(nombre)}`;
}

/** PDF listo para devolver desde un controlador (inline por omisión). */
export function respuestaPdf(
  buffer: Buffer,
  nombre: string,
  inline = true,
): StreamableFile {
  return new StreamableFile(buffer, {
    type: 'application/pdf',
    disposition: dispositionDe(nombre, inline ? 'inline' : 'attachment'),
    length: buffer.length,
  });
}

/** Nombre de Excel que dice qué es y de cuándo: del periodo si lo hay, si no del día de hoy. */
export function nombreExcel(
  reporte: string,
  inicio?: string,
  fin?: string,
): string {
  const fecha = inicio && fin ? `${inicio}-a-${fin}` : hoyMexico();
  return `${reporte}-${fecha}.xlsx`;
}

/** Excel (.xlsx) listo para descargar desde un controlador. */
export function respuestaExcel(buffer: Buffer, nombre: string): StreamableFile {
  return new StreamableFile(buffer, {
    type: TIPO_XLSX,
    disposition: dispositionDe(nombre, 'attachment'),
    length: buffer.length,
  });
}
