import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { DeclaracionesController } from './declaraciones.controller';
import { ROLES_DECLARACIONES } from '../common/roles-pantallas';

describe('DeclaracionesController', () => {
  it('cada endpoint declara los roles de Declaraciones', () => {
    const esperados = [
      'aclaraciones',
      'fiscalFilas',
      'fiscalExcel',
      'fiscalDocumento',
      'fiscalAclaraciones',
      'fiscalAclaracionesExcel',
      'fiscalAclaracionDocumento',
    ];
    const proto = DeclaracionesController.prototype as unknown as Record<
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
        roles: ROLES_DECLARACIONES,
      });
    }
  });

  it('GET aclaraciones devuelve las filas del servicio', async () => {
    const filas = [{ id: 1 }];
    const reportes = { aclaraciones: jest.fn().mockResolvedValue(filas) };
    const controlador = new DeclaracionesController(
      reportes as never,
      {} as never,
    );
    expect(await controlador.aclaraciones()).toBe(filas);
    expect(reportes.aclaraciones).toHaveBeenCalledTimes(1);
  });

  describe('comprobante fiscal', () => {
    const crear = (fiscal: Record<string, unknown>) =>
      new DeclaracionesController({} as never, fiscal as never);

    it('GET fiscal y aclaraciones-fiscal devuelven las filas del servicio', async () => {
      const filas = [{ id: 1, documentoId: 5 }];
      const fiscal = {
        fiscal: jest.fn().mockResolvedValue(filas),
        aclaraciones: jest.fn().mockResolvedValue(filas),
      };
      const controlador = crear(fiscal);
      expect(await controlador.fiscalFilas()).toBe(filas);
      expect(await controlador.fiscalAclaraciones()).toBe(filas);
    });

    it('los Excel llevan el reporte y la fecha en el nombre', async () => {
      const fiscal = {
        excelFiscal: jest.fn().mockResolvedValue(Buffer.from('x')),
        excelAclaraciones: jest.fn().mockResolvedValue(Buffer.from('x')),
      };
      const controlador = crear(fiscal);
      const a = await controlador.fiscalExcel();
      const b = await controlador.fiscalAclaracionesExcel();
      expect(a.getHeaders().disposition).toMatch(
        /filename="comprobante-fiscal-\d{4}-\d\d-\d\d\.xlsx"/,
      );
      expect(b.getHeaders().disposition).toContain(
        'filename="aclaraciones-fiscal-2',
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
