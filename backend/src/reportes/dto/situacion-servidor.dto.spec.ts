import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SituacionServidorPdfDto } from './reportes.dto';

const errores = async (observaciones: unknown) => {
  const dto = plainToInstance(SituacionServidorPdfDto, { observaciones });
  const lista = await validate(dto);
  return { dto, campos: lista.map((e) => e.property) };
};

describe('SituacionServidorPdfDto', () => {
  it('acepta el texto y lo recorta', async () => {
    const { dto, campos } = await errores('  Oficio 123  ');
    expect(campos).toEqual([]);
    expect(dto.observaciones).toBe('Oficio 123');
  });

  it.each(['', '   ', undefined, null, 5])('rechaza %p', async (valor) => {
    expect((await errores(valor)).campos).toContain('observaciones');
  });

  it('acepta 5000 caracteres y rechaza 5001', async () => {
    expect((await errores('a'.repeat(5000))).campos).toEqual([]);
    expect((await errores('a'.repeat(5001))).campos).toContain('observaciones');
  });
});
