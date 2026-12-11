import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { EstadisticasController } from './estadisticas.controller';
import { ROLES_ESTADISTICAS } from '../common/roles-pantallas';

describe('EstadisticasController', () => {
  it('cada endpoint declara los roles de Estadísticas', () => {
    const esperados = ['estadisticasPorRango', 'generalExcel'];
    const proto = EstadisticasController.prototype as unknown as Record<
      string,
      unknown
    >;
    const metodos = Object.getOwnPropertyNames(proto).filter(
      (n) => n !== 'constructor',
    );
    expect(metodos.sort()).toEqual([...esperados].sort());
    for (const metodo of esperados) {
      const declarados: unknown = Reflect.getMetadata(
        ROLES_KEY,
        proto[metodo] as object,
      );
      expect({ metodo, roles: declarados }).toEqual({
        metodo,
        roles: ROLES_ESTADISTICAS,
      });
    }
  });

  it('GET excel exporta el mismo Excel general', async () => {
    const reportes = { general: jest.fn().mockResolvedValue(Buffer.from('x')) };
    const controlador = new EstadisticasController(
      reportes as never,
      {} as never,
    );
    const r = await controlador.generalExcel({
      dependencia: 'todas',
      fecha_inicio: '2026-01-01',
      fecha_fin: '2026-12-31',
      tipo_movimiento_id: 1,
      enviados: 0,
    });
    expect(reportes.general).toHaveBeenCalledTimes(1);
    expect(r.getHeaders().disposition).toContain(
      'filename="reporte-general-2026-01-01-a-2026-12-31.xlsx"',
    );
  });
});
