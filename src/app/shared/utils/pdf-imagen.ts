const codificador = new TextEncoder();

function juntar(partes: Uint8Array[]): Uint8Array {
  const total = partes.reduce((suma, p) => suma + p.length, 0);
  const salida = new Uint8Array(total);
  let posicion = 0;
  for (const parte of partes) {
    salida.set(parte, posicion);
    posicion += parte.length;
  }
  return salida;
}

/** Bytes de un data URL en base64 (p. ej. 'data:image/jpeg;base64,...'). */
export function bytesDeDataUrl(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const binario = atob(base64);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
  return bytes;
}

/**
 * PDF de una sola página con una imagen JPEG a toda la hoja. La página mide lo
 * mismo que la imagen (1 px = 0.75 pt, a 96 ppp); `escala` es cuántos píxeles
 * de la imagen hay por píxel de pantalla (imagen exportada al doble = 2). Sin
 * librerías: el JPEG se incrusta tal cual con el filtro DCTDecode.
 */
export function pdfDeImagenJpeg(
  jpeg: Uint8Array,
  ancho: number,
  alto: number,
  escala = 1,
): Uint8Array {
  const w = Math.round((ancho / escala) * 0.75);
  const h = Math.round((alto / escala) * 0.75);
  const contenido = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`;
  const texto = (s: string) => codificador.encode(s);

  const objetos: Uint8Array[][] = [
    [texto('<< /Type /Catalog /Pages 2 0 R >>')],
    [texto('<< /Type /Pages /Kids [3 0 R] /Count 1 >>')],
    [
      texto(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] ` +
          '/Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>',
      ),
    ],
    [texto(`<< /Length ${contenido.length} >>\nstream\n${contenido}\nendstream`)],
    [
      texto(
        `<< /Type /XObject /Subtype /Image /Width ${ancho} /Height ${alto} ` +
          `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`,
      ),
      jpeg,
      texto('\nendstream'),
    ],
  ];

  const partes: Uint8Array[] = [texto('%PDF-1.4\n')];
  let largo = partes[0].length;
  const posiciones: number[] = [];
  objetos.forEach((cuerpo, i) => {
    posiciones.push(largo);
    const objeto = juntar([texto(`${i + 1} 0 obj\n`), ...cuerpo, texto('\nendobj\n')]);
    partes.push(objeto);
    largo += objeto.length;
  });

  const filas = posiciones.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('');
  partes.push(
    texto(
      `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${filas}` +
        `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${largo}\n%%EOF\n`,
    ),
  );
  return juntar(partes);
}
