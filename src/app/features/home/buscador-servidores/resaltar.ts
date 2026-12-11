import { MARCAS_COMBINADAS } from '../../../shared/utils/texto';

export interface Segmento {
  texto: string;
  resaltado: boolean;
}

/** Minúsculas y sin acentos, conservando un mapa hacia las posiciones originales. */
function normalizarConMapa(texto: string): { norm: string; mapa: number[] } {
  let norm = '';
  const mapa: number[] = [];
  for (let i = 0; i < texto.length; i++) {
    const n = texto[i].toLowerCase().normalize('NFD').replace(MARCAS_COMBINADAS, '');
    for (const c of n) {
      norm += c;
      mapa.push(i);
    }
  }
  return { norm, mapa };
}

/**
 * Divide el texto en segmentos marcando cada palabra de la consulta, en cualquier parte
 * del texto y sin distinguir acentos ni mayúsculas.
 */
export function resaltar(texto: string, consulta: string): Segmento[] {
  if (!texto) return [];
  const palabras = [
    ...new Set(
      normalizarConMapa(consulta.trim())
        .norm.split(/\s+/)
        .filter((p) => p),
    ),
  ];
  if (!palabras.length) return [{ texto, resaltado: false }];
  const { norm, mapa } = normalizarConMapa(texto);
  const marcado = new Array<boolean>(texto.length).fill(false);
  for (const palabra of palabras) {
    for (let pos = norm.indexOf(palabra); pos >= 0; pos = norm.indexOf(palabra, pos + 1)) {
      for (let i = mapa[pos]; i <= mapa[pos + palabra.length - 1]; i++) marcado[i] = true;
    }
  }
  // Agrupa posiciones contiguas con el mismo estado en segmentos.
  const segmentos: Segmento[] = [];
  let ini = 0;
  for (let i = 1; i <= texto.length; i++) {
    if (i === texto.length || marcado[i] !== marcado[ini]) {
      segmentos.push({ texto: texto.slice(ini, i), resaltado: marcado[ini] });
      ini = i;
    }
  }
  return segmentos;
}
