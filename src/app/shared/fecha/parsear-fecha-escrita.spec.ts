import {
  enmascararFecha,
  formatearFechaEscrita,
  parsearFechaEscrita,
  parsearRangoEscrito,
} from './parsear-fecha-escrita';

describe('parsearFechaEscrita', () => {
  it.each([
    ['18/08/2026', '2026-08-18'],
    ['18-08-2026', '2026-08-18'],
    ['18.08.2026', '2026-08-18'],
    ['18-08-26', '2026-08-18'],
    ['1/2/26', '2026-02-01'],
    ['18082026', '2026-08-18'],
    ['180826', '2026-08-18'],
    ['2026-08-18', '2026-08-18'],
    ['20260818', '2026-08-18'],
    ['  18/08/2026  ', '2026-08-18'],
    ['29/02/2024', '2024-02-29'],
  ])('lee «%s» como %s', (texto, esperado) => {
    expect(parsearFechaEscrita(texto)).toBe(esperado);
  });

  it.each([
    '',
    '   ',
    'hola',
    '31/02/2026',
    '29/02/2025',
    '00/01/2026',
    '10/13/2026',
    '1/1',
    '123',
  ])('rechaza «%s»', (texto) => {
    expect(parsearFechaEscrita(texto)).toBeNull();
  });

  it('null e indefinido dan null', () => {
    expect(parsearFechaEscrita(null)).toBeNull();
    expect(parsearFechaEscrita(undefined)).toBeNull();
  });
});

describe('parsearRangoEscrito', () => {
  const esperado = { inicio: '2026-08-18', fin: '2026-12-11' };

  it.each([
    '18-08-26 11-12-26',
    '18/08/2026 - 11/12/2026',
    '18082026 11122026',
    '18/08/2026 – 11/12/2026',
    '18/08/2026  —  11/12/2026',
    '18/08/2026 a 11/12/2026',
    '18/08/2026 al 11/12/2026',
    '18/08/2026-11/12/2026',
    '18082026-11122026',
    '18-08-26-11-12-26',
    '2026-08-18 2026-12-11',
    '2026-08-18 - 2026-12-11',
  ])('lee «%s»', (texto) => {
    expect(parsearRangoEscrito(texto)).toEqual(esperado);
  });

  it.each(['', '18/08/2026', 'hola mundo', '18/08/2026 - 31/02/2026', '1 2 3'])(
    'rechaza «%s»',
    (texto) => {
      expect(parsearRangoEscrito(texto)).toBeNull();
    },
  );

  it('no valida el orden de las fechas', () => {
    expect(parsearRangoEscrito('11-12-26 18-08-26')).toEqual({
      inicio: '2026-12-11',
      fin: '2026-08-18',
    });
  });
});

describe('enmascararFecha', () => {
  /** Simula el teclado: aplica la máscara tras cada carácter. */
  const teclear = (texto: string, rango = false): string => {
    let valor = '';
    for (const c of texto) valor = enmascararFecha(valor + c, { rango });
    return valor;
  };

  it('una fecha: pone los guiones solos', () => {
    expect(teclear('1')).toBe('1');
    expect(teclear('18')).toBe('18');
    expect(teclear('180')).toBe('18-0');
    expect(teclear('180826')).toBe('18-08-26');
    expect(teclear('18082026')).toBe('18-08-2026');
    expect(teclear('180820261')).toBe('18-08-2026');
  });

  it('acepta separadores escritos y completa con cero', () => {
    expect(teclear('18/08/26')).toBe('18-08-26');
    expect(teclear('1/2/26')).toBe('01-02-26');
    expect(teclear('18.08.2026')).toBe('18-08-2026');
    expect(teclear('18/')).toBe('18-');
  });

  it('descarta lo que no es dígito ni separador', () => {
    expect(teclear('1a8b')).toBe('18');
  });

  it('periodo: al completar la primera fecha pasa a la segunda', () => {
    expect(teclear('180826', true)).toBe('18-08-26 - ');
    expect(teclear('1808261', true)).toBe('18-08-26 - 1');
    expect(teclear('180826111226', true)).toBe('18-08-26 - 11-12-26');
  });

  it('periodo: año de 4 dígitos cuando empieza con 20', () => {
    expect(teclear('180820', true)).toBe('18-08-20');
    expect(teclear('18082026', true)).toBe('18-08-2026 - ');
    expect(teclear('1808202611122026', true)).toBe('18-08-2026 - 11-12-2026');
  });

  it('periodo: pegar con separadores y guion largo', () => {
    expect(enmascararFecha('18/08/2026 - 11/12/2026', { rango: true })).toBe(
      '18-08-2026 - 11-12-2026',
    );
    expect(enmascararFecha('18-08-26  —  11-12-26', { rango: true })).toBe('18-08-26 - 11-12-26');
  });

  it('borrando quita los separadores sobrantes y no vuelve a avanzar', () => {
    expect(enmascararFecha('18-08-26 -', { rango: true, borrando: true })).toBe('18-08-26');
    expect(enmascararFecha('18-', { borrando: true })).toBe('18');
    expect(enmascararFecha('18-08-26 - 1', { rango: true, borrando: true })).toBe('18-08-26 - 1');
  });
});

describe('formatearFechaEscrita', () => {
  it('da dd-mm-aaaa y vacío sin fecha', () => {
    expect(formatearFechaEscrita('2026-08-18')).toBe('18-08-2026');
    expect(formatearFechaEscrita(null)).toBe('');
  });
});
