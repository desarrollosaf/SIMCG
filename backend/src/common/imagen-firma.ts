export interface TipoImagen {
  mime: string;
  extension: string;
}

/**
 * Tipo real de una imagen según los primeros bytes (PNG, JPEG o GIF); null si no
 * lo es. No se confía en la extensión ni en el tipo que declara el navegador.
 */
export function tipoImagenPorFirma(buffer: Buffer): TipoImagen | null {
  const empieza = (...bytes: number[]) =>
    buffer.length >= bytes.length && bytes.every((b, i) => buffer[i] === b);
  if (empieza(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) {
    return { mime: 'image/png', extension: 'png' };
  }
  if (empieza(0xff, 0xd8, 0xff)) {
    return { mime: 'image/jpeg', extension: 'jpg' };
  }
  const cabecera = buffer.subarray(0, 6).toString('latin1');
  if (cabecera === 'GIF87a' || cabecera === 'GIF89a') {
    return { mime: 'image/gif', extension: 'gif' };
  }
  return null;
}
