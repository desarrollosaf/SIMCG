const MARCAS_DE_ACENTO = /[̀-ͯ]/g;

// Quita los acentos: "DIRECCIÓN" -> "DIRECCION".
export const quitarAcentos = (texto: string): string =>
  texto.normalize('NFD').replace(MARCAS_DE_ACENTO, '');

// Sin acentos, en mayúsculas, sin puntos y con espacios simples:
// "C.U.R.P" -> "CURP", "CVE. DIRECCIÓN" -> "CVE DIRECCION", "nivel_empleo" -> "NIVEL EMPLEO".
export function normalizarTitulo(texto: string): string {
  return quitarAcentos(texto)
    .toUpperCase()
    .replace(/\./g, '')
    .replace(/[^A-Z0-9Ñ]+/g, ' ')
    .trim();
}

// Mayúsculas en español de México; null o undefined => ''.
export const mayusculas = (valor: string | null | undefined): string =>
  (valor ?? '').toLocaleUpperCase('es-MX');

// Nombre y apellidos separados por un espacio; omite los vacíos.
export const nombreCompleto = (s: {
  nombre: string;
  primerApellido: string;
  segundoApellido?: string | null;
}): string =>
  [s.nombre, s.primerApellido, s.segundoApellido].filter(Boolean).join(' ');

// Escapa los caracteres especiales de HTML.
export const escaparHtml = (valor: string): string =>
  valor
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
