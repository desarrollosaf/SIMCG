/** Marcas de acento que quedan sueltas al descomponer el texto (NFD). */
export const MARCAS_COMBINADAS = /[̀-ͯ]/g;

/** Minúsculas y sin acentos, para comparar y buscar. */
export const sinAcentos = (t: string): string =>
  t.normalize('NFD').replace(MARCAS_COMBINADAS, '').toLowerCase();

/** Orden alfabético en español, sin distinguir acentos ni mayúsculas. */
export const COLADOR_ES = new Intl.Collator('es', { sensitivity: 'base' });

/**
 * Búsqueda por palabras: todas deben aparecer en el texto de la fila (sin acentos ni
 * mayúsculas). `pajarDe` devuelve ese texto ya normalizado (ver `pajarNormalizado`).
 */
export function filtrarPorPalabras<T>(
  filas: T[],
  texto: string,
  pajarDe: (fila: T) => string,
): T[] {
  const palabras = sinAcentos(texto.trim()).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return filas;
  return filas.filter((f) => {
    const pajar = pajarDe(f);
    return palabras.every((p) => pajar.includes(p));
  });
}

/** Texto de búsqueda de una fila, sin acentos ni mayúsculas. */
export const pajarNormalizado =
  <T>(textoDe: (fila: T) => string) =>
  (fila: T): string =>
    sinAcentos(textoDe(fila));

/**
 * Igual que `pajarNormalizado`, pero calcula el texto una sola vez por fila: con muchas
 * filas (~20 mil del padrón) normalizar en cada tecla se nota. Las filas no deben mutar.
 */
export function pajarEnCache<T extends object>(textoDe: (fila: T) => string): (fila: T) => string {
  const cache = new WeakMap<T, string>();
  return (fila) => {
    let pajar = cache.get(fila);
    if (pajar === undefined) {
      pajar = sinAcentos(textoDe(fila));
      cache.set(fila, pajar);
    }
    return pajar;
  };
}

/** Ordena por un texto (sin acentos ni mayúsculas); calcula el valor de cada fila una vez. */
export function ordenarPorValor<T>(
  filas: T[],
  direccion: 'asc' | 'desc',
  valorDe: (fila: T) => string,
): T[] {
  const signo = direccion === 'asc' ? 1 : -1;
  return filas
    .map((fila) => ({ fila, valor: valorDe(fila) }))
    .sort((a, b) => signo * COLADOR_ES.compare(a.valor, b.valor))
    .map((x) => x.fila);
}
