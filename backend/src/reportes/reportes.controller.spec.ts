import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { ReportesController, ROLES_REPORTES } from './reportes.controller';

describe('ReportesController', () => {
  it('roles: Administrador, Consulta, Estadistica y Estadistica2 (sin Registro)', () => {
    expect(ROLES_REPORTES).toEqual([
      'Administrador',
      'Consulta',
      'Estadistica',
      'Estadistica2',
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, ReportesController)).toEqual(
      ROLES_REPORTES,
    );
  });

  it('GET /reportes/aclaraciones devuelve las filas del servicio', async () => {
    const filas = [{ id: 1 }];
    const reportes = { aclaraciones: jest.fn().mockResolvedValue(filas) };
    const controlador = new ReportesController(
      reportes as never,
      {} as never,
      {} as never,
      {} as never,
    );
    expect(await controlador.aclaraciones()).toBe(filas);
    expect(reportes.aclaraciones).toHaveBeenCalledTimes(1);
  });
});
