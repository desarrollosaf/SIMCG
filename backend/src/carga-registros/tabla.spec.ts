import * as XLSX from 'xlsx-js-style';
import { fechaDeSerial, leerTabla, parsearFechaFlexible } from './tabla';

const libro = (filas: unknown[][], nombre = 'datos.xlsx') => {
  const hoja = XLSX.utils.aoa_to_sheet(filas);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, hoja, 'Hoja1');
  return {
    buffer: Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })),
    originalname: nombre,
  };
};

describe('leerTabla', () => {
  it('lee un xlsx: encabezado, números como texto y espacios recortados', () => {
    const t = leerTabla(
      libro([
        ['FECHA DE MOVIMIENTO', ' R.F.C. ', 'HOMCVE', 'CVE. ISSEMYM'],
        [46249, 'BOBJ840713', ' 6J8', 901941],
      ]),
    );
    expect(t.formato).toBe('xlsx');
    expect(t.encabezados).toEqual([
      'FECHA DE MOVIMIENTO',
      'R.F.C.',
      'HOMCVE',
      'CVE. ISSEMYM',
    ]);
    expect(t.filas).toEqual([
      { renglon: 2, celdas: ['46249', 'BOBJ840713', '6J8', '901941'] },
    ]);
  });

  it('descarta renglones vacíos pero conserva la numeración de Excel', () => {
    const t = leerTabla(
      libro([
        ['A', 'B'],
        ['', ''],
        ['x', 'y'],
      ]),
    );
    expect(t.filas).toEqual([{ renglon: 3, celdas: ['x', 'y'] }]);
  });

  it('sigue leyendo CSV', () => {
    const t = leerTabla({
      buffer: Buffer.from('a;b\n1;2\n'),
      originalname: 'x.csv',
    });
    expect(t).toEqual({
      formato: 'csv',
      encabezados: ['a', 'b'],
      filas: [{ renglon: 2, celdas: ['1', '2'] }],
    });
  });

  it('rechaza formatos, archivos vacíos y sin datos', () => {
    expect(() =>
      leerTabla({ buffer: Buffer.from('x'), originalname: 'x.pdf' }),
    ).toThrow('Excel');
    expect(() => leerTabla(undefined)).toThrow('Adjunta');
    expect(() => leerTabla(libro([['A', 'B']]))).toThrow('renglones de datos');
    expect(() =>
      leerTabla({ buffer: Buffer.from('no es excel'), originalname: 'x.xlsx' }),
    ).toThrow();
  });
});

describe('fechas de Excel', () => {
  it('convierte números de serie', () => {
    expect(fechaDeSerial('46249')).toBe('2026-08-15');
    expect(fechaDeSerial('45763')).toBe('2025-04-16');
    expect(fechaDeSerial('46249.5')).toBe('2026-08-15');
  });

  it('no confunde un año ni acepta basura', () => {
    expect(fechaDeSerial('2025')).toBeNull();
    expect(fechaDeSerial('abc')).toBeNull();
    expect(fechaDeSerial('9999999')).toBeNull();
  });

  it('parsearFechaFlexible acepta dd/mm/aaaa, aaaa-mm-dd y serial', () => {
    expect(parsearFechaFlexible('15/01/2025')).toBe('2025-01-15');
    expect(parsearFechaFlexible('2025-01-15')).toBe('2025-01-15');
    expect(parsearFechaFlexible('45763')).toBe('2025-04-16');
    expect(parsearFechaFlexible('31/02/2025')).toBeNull();
  });
});
