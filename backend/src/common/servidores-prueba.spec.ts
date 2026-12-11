import { esCorreoPrueba, idsServidoresPrueba } from './servidores-prueba';

describe('esCorreoPrueba', () => {
  it('detecta dominios reservados y .test, sin mayúsculas ni espacios', () => {
    expect(esCorreoPrueba('a@example.com')).toBe(true);
    expect(esCorreoPrueba('  A@EXAMPLE.ORG ')).toBe(true);
    expect(esCorreoPrueba('a@example.net')).toBe(true);
    expect(esCorreoPrueba('a@servidor.test')).toBe(true);
  });

  it('no confunde correos reales que contienen «example»', () => {
    expect(esCorreoPrueba('maria.example@yahoo.com.mx')).toBe(false);
    expect(esCorreoPrueba('algoexample@yahoo.com.mx')).toBe(false);
    expect(esCorreoPrueba('a@sub.example.com')).toBe(false);
    expect(esCorreoPrueba('a@contest.mx')).toBe(false);
  });

  it('vacío o sin arroba no es de prueba', () => {
    expect(esCorreoPrueba(null)).toBe(false);
    expect(esCorreoPrueba('')).toBe(false);
    expect(esCorreoPrueba('example.com')).toBe(false);
  });
});

describe('idsServidoresPrueba', () => {
  it('incluye solo a quien tiene todos sus correos de prueba', () => {
    const ids = idsServidoresPrueba([
      { servidorPublicoId: '1', email: 'a@example.com' },
      { servidorPublicoId: 2, email: 'b@example.com' },
      { servidorPublicoId: 2, email: 'real@gob.mx' },
      { servidorPublicoId: 3, email: 'algoexample@yahoo.com.mx' },
      { servidorPublicoId: 4, email: null },
      { servidorPublicoId: 5, email: 'x@EXAMPLE.net' },
      { servidorPublicoId: 5, email: 'y@algo.test' },
    ]);
    expect(ids.sort()).toEqual([1, 5]);
  });

  it('quien no tiene usuario no es de prueba', () => {
    expect(idsServidoresPrueba([])).toEqual([]);
  });
});
