import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { ReportesController } from './reportes.controller';
import { ROLES_REPORTES } from '../common/roles-pantallas';

describe('ReportesController', () => {
  it('cada endpoint declara los roles de su pantalla', () => {
    const esperados = [
      'generalExcel',
      'noObligadosExcel',
      'padron',
      'dependencias',
      'servidoresSituacion',
      'situacionServidorPdf',
    ];
    const proto = ReportesController.prototype as unknown as Record<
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
        roles: ROLES_REPORTES,
      });
    }
  });

  it('GET general/excel usa el servicio general y lleva el periodo en el nombre', async () => {
    const reportes = { general: jest.fn().mockResolvedValue(Buffer.from('x')) };
    const controlador = new ReportesController(reportes as never, {} as never);
    const r = await controlador.generalExcel({
      dependencia: 'todas',
      fecha_inicio: '2026-01-01',
      fecha_fin: '2026-12-31',
      tipo_movimiento_id: 1,
      enviados: 1,
    });
    expect(reportes.general).toHaveBeenCalledTimes(1);
    expect(r.getHeaders().disposition).toContain(
      'filename="reporte-general-2026-01-01-a-2026-12-31.xlsx"',
    );
  });
});
