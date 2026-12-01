import { BadRequestException } from '@nestjs/common';
import {
  parsearMapeos,
  parsearOpciones,
  parsearSeleccion,
} from './opciones-carga';

describe('parsearOpciones', () => {
  it('sin datos devuelve opciones vacías', () => {
    expect(parsearOpciones()).toEqual({});
  });

  it('lee los renglones seleccionados sin repetidos', () => {
    expect(parsearOpciones(undefined, '[2,3,3]').renglones).toEqual([2, 3]);
  });

  it('acepta una lista vacía de renglones', () => {
    expect(parsearOpciones(undefined, '[]').renglones).toEqual([]);
  });

  it.each(['{"a":1}', '["2"]', '[0]', '[-1]', '[1.5]', 'no-json'])(
    'rechaza renglones inválidos: %s',
    (valor) => {
      expect(() => parsearOpciones(undefined, valor)).toThrow(
        BadRequestException,
      );
    },
  );
});

describe('parsearMapeos', () => {
  it('sin datos devuelve opciones vacías por archivo', () => {
    expect(parsearMapeos(undefined, 2)).toEqual([{}, {}]);
  });

  it('asigna el mapeo al archivo indicado', () => {
    expect(parsearMapeos('{"1":{"curp":3}}', 2)).toEqual([
      {},
      { mapeo: { curp: 3 } },
    ]);
  });

  it.each(['{"2":{}}', '{"0":[1]}', '[]', 'no-json'])('rechaza: %s', (v) => {
    expect(() => parsearMapeos(v, 2)).toThrow(BadRequestException);
  });
});

describe('parsearSeleccion', () => {
  it('lee los renglones por archivo sin repetidos', () => {
    expect(parsearSeleccion('[{"archivo":1,"renglones":[2,2,3]}]', 2)).toEqual([
      { archivo: 1, renglones: [2, 3] },
    ]);
  });

  it.each([
    undefined,
    '{}',
    '[{"archivo":5,"renglones":[2]}]',
    '[{"archivo":0,"renglones":[0]}]',
    '[{"archivo":0}]',
  ])('rechaza: %s', (v) => {
    expect(() => parsearSeleccion(v, 2)).toThrow(BadRequestException);
  });
});
