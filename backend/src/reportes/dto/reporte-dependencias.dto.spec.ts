import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { MENSAJE_TODAS_Y_TODOS, ReporteDependenciasDto } from './reportes.dto';

const base = {
  dependencia: '5',
  fecha_inicio: '2026-01-01',
  fecha_fin: '2026-06-30',
  movimiento: '3',
};

const validar = async (extra: Record<string, unknown> = {}) => {
  const dto = plainToInstance(ReporteDependenciasDto, { ...base, ...extra });
  const lista = await validate(dto);
  return lista.map((e) => ({
    campo: e.property,
    mensajes: Object.values(e.constraints ?? {}),
  }));
};

describe('ReporteDependenciasDto', () => {
  it('acepta una dependencia con un movimiento', async () => {
    expect(await validar()).toEqual([]);
  });

  it('acepta una dependencia con TODOS los movimientos', async () => {
    expect(await validar({ movimiento: 'TODOS' })).toEqual([]);
  });

  it('acepta TODAS las dependencias con un movimiento', async () => {
    expect(await validar({ dependencia: 'TODAS', movimiento: '1' })).toEqual(
      [],
    );
  });

  it('rechaza TODAS las dependencias con TODOS los movimientos con el mensaje del viejo', async () => {
    const errores = await validar({
      dependencia: 'TODAS',
      movimiento: 'TODOS',
    });
    expect(errores).toEqual([
      { campo: 'movimiento', mensajes: [MENSAJE_TODAS_Y_TODOS] },
    ]);
    expect(MENSAJE_TODAS_Y_TODOS).toBe(
      'Seleccionar tipo de movimiento para todas las dependencias.',
    );
  });

  it.each(['5', '0', '', 'todos', 'x', undefined])(
    'rechaza el movimiento %s (intereses no es reportable)',
    async (movimiento) => {
      const campos = (await validar({ movimiento })).map((e) => e.campo);
      expect(campos).toContain('movimiento');
    },
  );

  it.each(['', '0', 'todas', '9x', undefined])(
    'rechaza la dependencia %s',
    async (dependencia) => {
      const campos = (await validar({ dependencia })).map((e) => e.campo);
      expect(campos).toContain('dependencia');
    },
  );

  it('rechaza fechas inexistentes y fecha de término anterior a la de inicio', async () => {
    const inicio = await validar({ fecha_inicio: '2026-02-31' });
    expect(inicio.map((e) => e.campo)).toContain('fecha_inicio');
    const fin = await validar({ fecha_fin: '2025-12-31' });
    expect(fin.map((e) => e.campo)).toEqual(['fecha_fin']);
  });
});
