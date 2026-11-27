import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ReporteGeneralDto } from './reportes.dto';

const base = {
  dependencia: '5',
  fecha_inicio: '2026-01-01',
  fecha_fin: '2026-06-30',
  tipo_movimiento_id: '3',
  enviados: '1',
};

const errores = async (extra: Record<string, unknown> = {}) => {
  const dto = plainToInstance(ReporteGeneralDto, { ...base, ...extra });
  const lista = await validate(dto);
  return { dto, campos: lista.map((e) => e.property) };
};

describe('ReporteGeneralDto', () => {
  it('acepta una consulta válida y convierte los números', async () => {
    const { dto, campos } = await errores();
    expect(campos).toEqual([]);
    expect(dto.tipo_movimiento_id).toBe(3);
    expect(dto.enviados).toBe(1);
  });

  it('acepta TODAS y enviados 0', async () => {
    const { campos } = await errores({ dependencia: 'TODAS', enviados: '0' });
    expect(campos).toEqual([]);
  });

  it.each(['', '0', '-1', '9x', 'todas', '1.5', undefined])(
    'rechaza la dependencia %s',
    async (dependencia) => {
      expect((await errores({ dependencia })).campos).toContain('dependencia');
    },
  );

  it('rechaza fechas inexistentes o ausentes', async () => {
    expect((await errores({ fecha_inicio: '2026-02-31' })).campos).toContain(
      'fecha_inicio',
    );
    expect((await errores({ fecha_fin: undefined })).campos).toContain(
      'fecha_fin',
    );
  });

  it('rechaza fecha de término anterior a la de inicio', async () => {
    const { campos } = await errores({ fecha_fin: '2025-12-31' });
    expect(campos).toEqual(['fecha_fin']);
  });

  it('acepta el mismo día como inicio y término', async () => {
    expect((await errores({ fecha_fin: '2026-01-01' })).campos).toEqual([]);
  });

  it.each(['5', '0', '', 'x', undefined])(
    'rechaza el tipo de movimiento %s',
    async (tipo_movimiento_id) => {
      expect((await errores({ tipo_movimiento_id })).campos).toContain(
        'tipo_movimiento_id',
      );
    },
  );

  it.each(['2', '', 'si', undefined])(
    'rechaza enviados %s',
    async (enviados) => {
      expect((await errores({ enviados })).campos).toContain('enviados');
    },
  );
});
