import {
  COLADOR_ES,
  filtrarPorPalabras,
  ordenarPorValor,
  pajarNormalizado,
  sinAcentos,
} from './texto';

describe('texto', () => {
  it('sinAcentos quita acentos y pasa a minúsculas', () => {
    expect(sinAcentos('ÁNGEL Pérez')).toBe('angel perez');
  });

  it('filtrarPorPalabras exige todas las palabras, sin acentos', () => {
    const filas = [{ n: 'José Pérez' }, { n: 'Ana López' }];
    const pajar = pajarNormalizado((f: { n: string }) => f.n);
    expect(filtrarPorPalabras(filas, 'jose perez', pajar)).toEqual([filas[0]]);
    expect(filtrarPorPalabras(filas, '  ', pajar)).toBe(filas);
    expect(filtrarPorPalabras(filas, 'xyz', pajar)).toEqual([]);
  });

  it('ordenarPorValor ordena en español en ambas direcciones sin mutar', () => {
    const filas = [{ n: 'Óscar' }, { n: 'ana' }, { n: 'Zoe' }];
    expect(ordenarPorValor(filas, 'asc', (f) => f.n).map((f) => f.n)).toEqual([
      'ana',
      'Óscar',
      'Zoe',
    ]);
    expect(ordenarPorValor(filas, 'desc', (f) => f.n).map((f) => f.n)).toEqual([
      'Zoe',
      'Óscar',
      'ana',
    ]);
    expect(filas[0].n).toBe('Óscar');
    expect(COLADOR_ES.compare('a', 'Á')).toBe(0);
  });
});
