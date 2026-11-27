import 'reflect-metadata';
import { armarEstadisticas, GrupoDeclaraciones } from './estadisticas';

const grupo = (
  tipoMovimientoId: number,
  obligado: boolean,
  enviado: boolean,
  total: number,
): GrupoDeclaraciones => ({ tipoMovimientoId, obligado, enviado, total });

const sinOficios = { preventivo: 0, omiso: 0 };

describe('armarEstadisticas', () => {
  it('sin datos devuelve los cuatro movimientos en cero y en orden', () => {
    const r = armarEstadisticas([], sinOficios, '2025-01-01', '2025-12-31');
    expect(r.movimientos.map((m) => m.tipoMovimientoId)).toEqual([1, 2, 3, 4]);
    expect(r.movimientos.every((m) => m.total === 0)).toBe(true);
    expect(r.totalObligados).toBe(0);
    expect(r.noObligados).toEqual({
      presentaron: 0,
      noPresentaron: 0,
      total: 0,
    });
    expect(r.fechaInicio).toBe('2025-01-01');
    expect(r.fechaFin).toBe('2025-12-31');
  });

  it('separa presentaron / no presentaron por movimiento y suma el total de obligados', () => {
    const r = armarEstadisticas(
      [
        grupo(1, true, true, 10),
        grupo(1, true, false, 2),
        grupo(3, true, true, 7),
        grupo(4, true, false, 1),
      ],
      sinOficios,
      '2025-01-01',
      '2025-12-31',
    );
    expect(r.movimientos[0]).toEqual({
      tipoMovimientoId: 1,
      presentaron: 10,
      noPresentaron: 2,
      total: 12,
    });
    expect(r.movimientos[1].total).toBe(0);
    expect(r.movimientos[2].presentaron).toBe(7);
    expect(r.movimientos[3].noPresentaron).toBe(1);
    expect(r.totalObligados).toBe(20);
  });

  it('los no obligados van aparte y no suman a los obligados', () => {
    const r = armarEstadisticas(
      [
        grupo(3, true, true, 5),
        grupo(3, false, true, 4),
        grupo(1, false, false, 3),
      ],
      sinOficios,
      '2025-01-01',
      '2025-12-31',
    );
    expect(r.totalObligados).toBe(5);
    expect(r.noObligados).toEqual({
      presentaron: 4,
      noPresentaron: 3,
      total: 7,
    });
  });

  it('ignora el movimiento de intereses (5)', () => {
    const r = armarEstadisticas(
      [grupo(5, true, true, 99), grupo(5, false, false, 99)],
      sinOficios,
      '2025-01-01',
      '2025-12-31',
    );
    expect(r.totalObligados).toBe(0);
    expect(r.noObligados.total).toBe(0);
  });

  it('pasa los oficios tal cual', () => {
    const r = armarEstadisticas(
      [],
      { preventivo: 3, omiso: 8 },
      '2025-01-01',
      '2025-12-31',
    );
    expect(r.oficios).toEqual({ preventivo: 3, omiso: 8 });
  });
});
