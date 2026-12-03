import { csvDeTabla, xlsDeTabla } from './exportar-tabla';
import { bytesDeDataUrl, pdfDeImagenJpeg } from './pdf-imagen';

const tabla = {
  encabezados: ['Tipo de movimiento', 'Presentaron'],
  filas: [
    ['MODIFICACIÓN', 7],
    ['A, "B"', 1],
  ],
};

describe('exportar-tabla', () => {
  it('CSV con BOM, acentos intactos y comillas escapadas', () => {
    const csv = csvDeTabla(tabla);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toContain('Tipo de movimiento,Presentaron\r\n');
    expect(csv).toContain('MODIFICACIÓN,7\r\n');
    expect(csv).toContain('"A, ""B""",1\r\n');
  });

  it('XLS en UTF-8 con una fila por dato y HTML escapado', () => {
    const xls = xlsDeTabla({ encabezados: ['a'], filas: [['<b>&']] }, 'Hoja');
    expect(xls).toContain('<meta charset="utf-8">');
    expect(xls).toContain('<th>a</th>');
    expect(xls).toContain('<td>&lt;b&gt;&amp;</td>');
    expect(xls).not.toContain('<b>');
  });
});

describe('neutralización de fórmulas', () => {
  const peligrosa = {
    encabezados: ['=SUMA(A1)', 'Dato'],
    filas: [
      ['+1+1', '-2+3'],
      ['@cmd', '\tx'],
      ['\rx', 'normal'],
      [-5, 'a=b'],
    ] as (string | number)[][],
  };

  it('el CSV antepone apóstrofo a los textos que Excel ejecutaría', () => {
    const csv = csvDeTabla(peligrosa);
    expect(csv).toContain("'=SUMA(A1),Dato");
    expect(csv).toContain("'+1+1,'-2+3");
    expect(csv).toContain("'@cmd");
    expect(csv).toContain("'\tx");
    expect(csv).toContain(`"'\rx"`);
    expect(csv).toContain(',a=b');
    expect(csv).toContain('-5,');
  });

  it('el XLS hace lo mismo y no toca números', () => {
    const xls = xlsDeTabla(peligrosa, 'Hoja');
    expect(xls).toContain("<td>'+1+1</td>");
    expect(xls).toContain("<th>'=SUMA(A1)</th>");
    expect(xls).toContain('<td>-5</td>');
    expect(xls).toContain('<td>a=b</td>');
  });
});

describe('pdf-imagen', () => {
  const texto = (bytes: Uint8Array) => new TextDecoder('latin1').decode(bytes);

  it('bytesDeDataUrl decodifica el base64', () => {
    expect(Array.from(bytesDeDataUrl('data:image/jpeg;base64,/9j/'))).toEqual([255, 216, 255]);
  });

  it('arma un PDF de una página con la imagen incrustada y xref correcto', () => {
    const jpeg = new Uint8Array([255, 216, 255, 217]);
    const pdf = pdfDeImagenJpeg(jpeg, 1800, 800, 2);
    const t = texto(pdf);
    expect(t.startsWith('%PDF-1.4')).toBe(true);
    expect(t.trimEnd().endsWith('%%EOF')).toBe(true);
    // 900 x 400 px en pantalla = 675 x 300 pt.
    expect(t).toContain('/MediaBox [0 0 675 300]');
    expect(t).toContain('/Width 1800 /Height 800');
    expect(t).toContain('/Filter /DCTDecode /Length 4');

    const inicioXref = Number(/startxref\n(\d+)/.exec(t)?.[1]);
    expect(t.slice(inicioXref, inicioXref + 4)).toBe('xref');
    const posiciones = [...t.matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
    expect(posiciones).toHaveLength(5);
    posiciones.forEach((p, i) => expect(t.slice(p, p + 7)).toBe(`${i + 1} 0 obj`));
  });
});
