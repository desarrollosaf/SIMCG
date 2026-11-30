import {
  nombreMayusculas,
  normalizarFolio,
  numeroOficio,
} from '../reportes/oficios';

// Reglas de texto de la ficha de usuario (GenerarReportes/user.blade.php del viejo).

/** El folio se imprime con relleno a 4 dígitos (el viejo anteponía "000" fijo). */
export function folioFicha(noFolio: string): string {
  const limpio = noFolio.trim();
  return /^\d+$/.test(limpio) ? limpio.padStart(4, '0') : limpio;
}

/** Número de oficio: CPL/DSP/MCG/{folio}/{año del folio}. */
export function numeroFicha(noFolio: string, anio: number): string {
  return numeroOficio(folioFicha(normalizarFolio(noFolio)), String(anio));
}

/** Nombre del servidor en mayúsculas, sin dobles espacios. */
export function nombreFicha(
  nombre: string,
  primerApellido: string | null | undefined,
  segundoApellido: string | null | undefined,
): string {
  return nombreMayusculas(nombre, primerApellido, segundoApellido);
}
