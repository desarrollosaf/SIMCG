/** Encabezado común de las columnas que muestran dependencia, dirección y departamento. */
export const ENCABEZADO_ADSCRIPCION = 'Dependencia / dirección';

type Texto = string | null | undefined;

const unir = (partes: Texto[], separador: string): string =>
  partes.filter((p): p is string => !!p && p.trim() !== '').join(separador);

/** «Dirección · Departamento», sin las partes vacías. */
export function direccionDepartamento(direccion: Texto, departamento: Texto): string {
  return unir([direccion, departamento], ' · ');
}

/**
 * Segundo nivel de la celda de dependencia: «Dirección · Departamento» y, si la tabla lo
 * tiene, el cargo en otra línea (la celda usa `completo` para respetar el salto de línea).
 */
export function subAdscripcion(direccion: Texto, departamento: Texto, cargo?: Texto): string {
  return unir([direccionDepartamento(direccion, departamento), cargo], '\n');
}

/** Dependencia, dirección y departamento en una línea (texto de ayuda y tarjetas). */
export function adscripcionTexto(
  dependencia: Texto,
  direccion: Texto,
  departamento: Texto,
): string {
  return unir([dependencia, direccion, departamento], ' · ');
}
