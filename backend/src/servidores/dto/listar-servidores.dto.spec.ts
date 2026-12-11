import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ListarServidoresDto } from './listar-servidores.dto';

const convertir = (plano: Record<string, unknown>) =>
  plainToInstance(ListarServidoresDto, plano);

describe('ListarServidoresDto', () => {
  it('ordena por nombre ascendente por defecto', async () => {
    const dto = convertir({});
    expect(dto.ordenar).toBe('nombre');
    expect(dto.direccion).toBe('asc');
    expect(await validate(dto)).toHaveLength(0);
  });

  it('convierte dependenciaId desde la query', async () => {
    const dto = convertir({ dependenciaId: '4' });
    expect(dto.dependenciaId).toBe(4);
    expect(await validate(dto)).toHaveLength(0);
  });

  it('rechaza valores inválidos', async () => {
    expect(await validate(convertir({ ordenar: 'otro' }))).not.toHaveLength(0);
    expect(await validate(convertir({ dependenciaId: '0' }))).not.toHaveLength(
      0,
    );
  });

  it('ya no acepta los filtros de estatus ni obligado', async () => {
    const errores = await validate(
      convertir({ estatus: 'baja', obligado: 'true' }),
      { whitelist: true, forbidNonWhitelisted: true },
    );
    expect(errores.map((e) => e.property).sort()).toEqual([
      'estatus',
      'obligado',
    ]);
  });
});
