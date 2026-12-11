import { resaltar } from './resaltar';

describe('resaltar', () => {
  it('marca la coincidencia respetando los acentos originales', () => {
    expect(resaltar('Detección', 'ecci')).toEqual([
      { texto: 'Det', resaltado: false },
      { texto: 'ecci', resaltado: true },
      { texto: 'ón', resaltado: false },
    ]);
  });

  it('sin consulta o sin texto no marca nada', () => {
    expect(resaltar('abc', '  ')).toEqual([{ texto: 'abc', resaltado: false }]);
    expect(resaltar('', 'a')).toEqual([]);
  });

  it('marca cada palabra de la consulta en cualquier parte, sin acentos ni mayúsculas', () => {
    expect(resaltar('JOSÉ LUIS PÉREZ', 'perez jose')).toEqual([
      { texto: 'JOSÉ', resaltado: true },
      { texto: ' LUIS ', resaltado: false },
      { texto: 'PÉREZ', resaltado: true },
    ]);
  });

  it('une palabras que se traslapan o son contiguas en un solo segmento', () => {
    expect(resaltar('abcdef', 'abc cde')).toEqual([
      { texto: 'abcde', resaltado: true },
      { texto: 'f', resaltado: false },
    ]);
  });

  it('marca todas las apariciones de una palabra', () => {
    const r = resaltar('ana mana', 'ana');
    expect(r.filter((s) => s.resaltado).map((s) => s.texto)).toEqual(['ana', 'ana']);
  });
});
