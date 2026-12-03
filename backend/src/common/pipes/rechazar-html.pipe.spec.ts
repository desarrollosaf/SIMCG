import { BadRequestException } from '@nestjs/common';
import { RechazarHtmlPipe } from './rechazar-html.pipe';

describe('RechazarHtmlPipe', () => {
  const pipe = new RechazarHtmlPipe();
  const body = { type: 'body' } as const;
  const query = { type: 'query' } as const;

  it('deja pasar texto normal, incluidos signos como < seguido de número', () => {
    const valor = {
      nombre: 'José Pérez',
      nota: 'menor a <5 y mayor a 2>1\nok\t',
    };
    expect(pipe.transform(valor, body)).toBe(valor);
  });

  it.each([
    '<script>',
    '<img src=x>',
    '</div>',
    '<!-- x -->',
    '<?php',
    'JaVaScRiPt:alert(1)',
  ])('rechaza %s', (texto) => {
    expect(() => pipe.transform({ a: texto }, body)).toThrow(
      BadRequestException,
    );
  });

  it('revisa strings anidados en objetos y arreglos y en la query', () => {
    expect(() => pipe.transform({ a: [{ b: { c: '<b>x' } }] }, body)).toThrow(
      BadRequestException,
    );
    expect(() => pipe.transform({ buscar: ['ok', '<x'] }, query)).toThrow(
      BadRequestException,
    );
  });

  it('rechaza caracteres de control pero permite \\n \\r \\t', () => {
    expect(() => pipe.transform({ a: 'x\u0000y' }, body)).toThrow(
      BadRequestException,
    );
    expect(() => pipe.transform({ a: 'x\u001by' }, body)).toThrow(
      BadRequestException,
    );
    expect(() => pipe.transform({ a: 'a\nb\r\nc\td' }, body)).not.toThrow();
  });

  it('no revisa password ni contrasena', () => {
    expect(() =>
      pipe.transform({ password: '<script>\u0001', contrasena: '<a' }, body),
    ).not.toThrow();
  });

  it('no revisa parámetros de ruta, archivos ni buffers', () => {
    expect(() =>
      pipe.transform('<script>', { type: 'param' } as never),
    ).not.toThrow();
    expect(() =>
      pipe.transform({ buffer: Buffer.from('<script>') }, body),
    ).not.toThrow();
  });
});
