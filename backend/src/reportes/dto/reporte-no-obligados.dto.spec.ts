import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ReporteNoObligadosDto } from './reportes.dto';

const base = {
  dependencia: 'TODAS',
  fecha_inicio: '2026-01-01',
  fecha_fin: '2026-06-30',
  tipo_movimiento_id: '2',
};

const campos = async (extra: Record<string, unknown> = {}) =>
  (
    await validate(
      plainToInstance(ReporteNoObligadosDto, { ...base, ...extra }),
    )
  ).map((e) => e.property);

describe('ReporteNoObligadosDto', () => {
  it('acepta una consulta válida sin enviados', async () => {
    expect(await campos()).toEqual([]);
    expect(await campos({ dependencia: '7' })).toEqual([]);
  });

  it('convierte el tipo de movimiento a número', () => {
    const dto = plainToInstance(ReporteNoObligadosDto, base);
    expect(dto.tipo_movimiento_id).toBe(2);
  });

  it.each(['', '0', 'todas', '9x', undefined])(
    'rechaza la dependencia %s',
    async (dependencia) => {
      expect(await campos({ dependencia })).toContain('dependencia');
    },
  );

  it('rechaza fechas inválidas y término anterior al inicio', async () => {
    expect(await campos({ fecha_inicio: '2026-02-31' })).toContain(
      'fecha_inicio',
    );
    expect(await campos({ fecha_fin: '2025-12-31' })).toEqual(['fecha_fin']);
  });

  it.each(['5', '0', '', undefined])(
    'rechaza el tipo de movimiento %s',
    async (tipo_movimiento_id) => {
      expect(await campos({ tipo_movimiento_id })).toContain(
        'tipo_movimiento_id',
      );
    },
  );
});
