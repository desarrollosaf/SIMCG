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
      {} as never,
    );
    expect(await controlador.aclaraciones()).toBe(filas);
    expect(reportes.aclaraciones).toHaveBeenCalledTimes(1);
  });

  describe('comprobante fiscal', () => {
    const crear = (fiscal: Record<string, unknown>) =>
      new ReportesController(
        {} as never,
        {} as never,
        {} as never,
        {} as never,
        fiscal as never,
      );

    it('GET fiscal y fiscal/aclaraciones devuelven las filas del servicio', async () => {
      const filas = [{ id: 1, documentoId: 5 }];
      const fiscal = {
        fiscal: jest.fn().mockResolvedValue(filas),
        aclaraciones: jest.fn().mockResolvedValue(filas),
      };
      const controlador = crear(fiscal);
      expect(await controlador.fiscalFilas()).toBe(filas);
      expect(await controlador.fiscalAclaraciones()).toBe(filas);
    });

    it('los Excel se llaman fiscal.xlsx y fiscal-aclaraciones.xlsx', async () => {
      const fiscal = {
        excelFiscal: jest.fn().mockResolvedValue(Buffer.from('x')),
        excelAclaraciones: jest.fn().mockResolvedValue(Buffer.from('x')),
      };
      const controlador = crear(fiscal);
      const a = await controlador.fiscalExcel();
      const b = await controlador.fiscalAclaracionesExcel();
      expect(a.getHeaders().disposition).toContain('filename="fiscal.xlsx"');
      expect(b.getHeaders().disposition).toContain(
        'filename="fiscal-aclaraciones.xlsx"',
      );
    });

    it('los documentos salen como PDF inline', async () => {
      const fiscal = {
        pdfFiscal: jest.fn().mockResolvedValue(Buffer.from('%PDF')),
        pdfAclaracion: jest.fn().mockResolvedValue(Buffer.from('%PDF')),
      };
      const controlador = crear(fiscal);
      const a = await controlador.fiscalDocumento(5);
      const b = await controlador.fiscalAclaracionDocumento(30);
      expect(fiscal.pdfFiscal).toHaveBeenCalledWith(5);
      expect(fiscal.pdfAclaracion).toHaveBeenCalledWith(30);
      expect(a.getHeaders().type).toBe('application/pdf');
      expect(a.getHeaders().disposition).toMatch(/^inline;/);
      expect(b.getHeaders().disposition).toMatch(/^inline;/);
    });
  });
});
