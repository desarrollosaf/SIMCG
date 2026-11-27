import { NotFoundException } from '@nestjs/common';
import { Op } from 'sequelize';
import { TIPO_ACLARACION_DOCUMENTO_SAT } from '../database/models/aclaracion.model';
import { FiscalService } from './fiscal.service';

type ArgsExcel = [string, number | null, Record<string, unknown>];

// El `where` de la primera llamada a un findAll/findOne simulado.
const dondeDe = (fn: jest.Mock): Record<string, unknown> =>
  (fn.mock.calls[0] as [{ where: Record<string, unknown> }])[0].where;

const declaracion = (id: number) => ({
  id,
  servidorPublicoId: id * 10,
  tipoMovimientoId: 1,
  fechaDeclaracion: '2026-01-01',
  fechaEnvio: null,
});

describe('FiscalService', () => {
  const documentoModel = {
    findAll: jest.fn(),
    findOne: jest.fn(),
    findByPk: jest.fn(),
  };
  const aclaracionModel = { findAll: jest.fn(), findOne: jest.fn() };
  const declaracionModel = { findAll: jest.fn() };
  const reportes = {
    filas: jest.fn(),
    excelDeclaraciones: jest.fn(),
  };
  const declaranet = {
    documentoFiscal: jest.fn(),
    documentoAclaracion: jest.fn(),
  };
  let servicio: FiscalService;
  const argsExcel = () =>
    reportes.excelDeclaraciones.mock.calls[0] as ArgsExcel;

  beforeEach(() => {
    jest.resetAllMocks();
    reportes.filas.mockImplementation((decls: { id: number }[]) =>
      Promise.resolve(decls.map((d) => ({ id: d.id }))),
    );
    servicio = new FiscalService(
      documentoModel as never,
      aclaracionModel as never,
      declaracionModel as never,
      reportes as never,
      declaranet as never,
    );
  });

  describe('fiscal()', () => {
    it('busca documentos con evidencia pendiente y declaraciones obligadas sin intereses', async () => {
      documentoModel.findAll.mockResolvedValue([
        { id: 5, declaracionId: 1 },
        { id: 6, declaracionId: 1 },
        { id: 7, declaracionId: 2 },
      ]);
      declaracionModel.findAll.mockResolvedValue([
        declaracion(1),
        declaracion(2),
      ]);

      const filas = await servicio.fiscal();

      expect(dondeDe(documentoModel.findAll)).toEqual({
        requiereCargarEvidencia: true,
      });
      const where = dondeDe(declaracionModel.findAll);
      expect(where.id).toEqual([1, 2]);
      expect(where.obligado).toEqual({ [Op.ne]: false });
      expect(where.tipoMovimientoId).toEqual({ [Op.ne]: 5 });
      // Con varios documentos por declaración se muestra el primero.
      expect(filas).toEqual([
        { id: 1, documentoId: 5 },
        { id: 2, documentoId: 7 },
      ]);
    });

    it('sin documentos devuelve vacío sin consultar declaraciones', async () => {
      documentoModel.findAll.mockResolvedValue([]);
      expect(await servicio.fiscal()).toEqual([]);
      expect(declaracionModel.findAll).not.toHaveBeenCalled();
    });
  });

  describe('aclaraciones()', () => {
    it('liga cada aclaración vigente de documento SAT con su declaración', async () => {
      aclaracionModel.findAll.mockResolvedValue([
        { id: 30, aclaracionableId: 5 },
        { id: 31, aclaracionableId: 5 },
        { id: 32, aclaracionableId: 8 },
      ]);
      documentoModel.findAll.mockResolvedValue([
        { id: 5, declaracionId: 1 },
        { id: 8, declaracionId: 2 },
      ]);
      declaracionModel.findAll.mockResolvedValue([
        declaracion(1),
        declaracion(2),
      ]);

      const filas = await servicio.aclaraciones();

      expect(dondeDe(aclaracionModel.findAll)).toEqual({
        aclaracionableType: TIPO_ACLARACION_DOCUMENTO_SAT,
      });
      expect(filas).toEqual([
        { id: 1, documentoId: 30 },
        { id: 2, documentoId: 32 },
      ]);
    });

    it('sin aclaraciones devuelve vacío', async () => {
      aclaracionModel.findAll.mockResolvedValue([]);
      expect(await servicio.aclaraciones()).toEqual([]);
      expect(documentoModel.findAll).not.toHaveBeenCalled();
    });
  });

  describe('Excel', () => {
    it('fiscal: pasa las declaraciones del reporte sin filtrar por dependencia', async () => {
      documentoModel.findAll.mockResolvedValue([{ id: 5, declaracionId: 1 }]);
      reportes.excelDeclaraciones.mockResolvedValue(Buffer.from('x'));

      await servicio.excelFiscal();

      const [hoja, dependencia, condicion] = argsExcel();
      expect(hoja).toBe('Fiscal');
      expect(dependencia).toBeNull();
      expect(condicion.id).toEqual([1]);
      expect(condicion.obligado).toEqual({ [Op.ne]: false });
      expect(condicion.tipoMovimientoId).toEqual({ [Op.ne]: 5 });
    });

    it('aclaraciones: hoja propia y, sin filas, una condición que no devuelve nada', async () => {
      aclaracionModel.findAll.mockResolvedValue([]);
      reportes.excelDeclaraciones.mockResolvedValue(Buffer.from('x'));

      await servicio.excelAclaraciones();

      const [hoja, , condicion] = argsExcel();
      expect(hoja).toBe('Fiscal aclaraciones');
      expect(condicion.id).toEqual([0]);
    });
  });

  describe('documento fiscal: valida el id', () => {
    it('lo pide a Declaranet si el documento pertenece al reporte', async () => {
      documentoModel.findOne.mockResolvedValue({ id: 5, declaracionId: 1 });
      declaracionModel.findAll.mockResolvedValue([declaracion(1)]);
      declaranet.documentoFiscal.mockResolvedValue(Buffer.from('%PDF'));

      const pdf = await servicio.pdfFiscal(5);

      expect(dondeDe(documentoModel.findOne)).toEqual({
        id: 5,
        requiereCargarEvidencia: true,
      });
      expect(declaranet.documentoFiscal).toHaveBeenCalledWith(5);
      expect(pdf.toString()).toBe('%PDF');
    });

    it('404 si el documento no existe o no requiere evidencia', async () => {
      documentoModel.findOne.mockResolvedValue(null);

      await expect(servicio.pdfFiscal(99)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(declaranet.documentoFiscal).not.toHaveBeenCalled();
    });

    it('404 si su declaración no es del reporte (no obligada o de intereses)', async () => {
      documentoModel.findOne.mockResolvedValue({ id: 5, declaracionId: 1 });
      declaracionModel.findAll.mockResolvedValue([]);

      await expect(servicio.pdfFiscal(5)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(declaranet.documentoFiscal).not.toHaveBeenCalled();
    });
  });

  describe('documento de aclaración: valida el id', () => {
    it('lo pide a Declaranet si la aclaración es de un documento del reporte', async () => {
      aclaracionModel.findOne.mockResolvedValue({
        id: 30,
        aclaracionableId: 5,
      });
      documentoModel.findByPk.mockResolvedValue({ id: 5, declaracionId: 1 });
      declaracionModel.findAll.mockResolvedValue([declaracion(1)]);
      declaranet.documentoAclaracion.mockResolvedValue(Buffer.from('%PDF'));

      await servicio.pdfAclaracion(30);

      expect(dondeDe(aclaracionModel.findOne)).toEqual({
        id: 30,
        aclaracionableType: TIPO_ACLARACION_DOCUMENTO_SAT,
      });
      expect(declaranet.documentoAclaracion).toHaveBeenCalledWith(30);
    });

    it('404 si la aclaración no existe o es de otro tipo', async () => {
      aclaracionModel.findOne.mockResolvedValue(null);

      await expect(servicio.pdfAclaracion(1)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(documentoModel.findByPk).not.toHaveBeenCalled();
      expect(declaranet.documentoAclaracion).not.toHaveBeenCalled();
    });

    it('404 si el documento ligado no existe o su declaración no es del reporte', async () => {
      aclaracionModel.findOne.mockResolvedValue({
        id: 30,
        aclaracionableId: 5,
      });
      documentoModel.findByPk.mockResolvedValue(null);
      await expect(servicio.pdfAclaracion(30)).rejects.toBeInstanceOf(
        NotFoundException,
      );

      documentoModel.findByPk.mockResolvedValue({ id: 5, declaracionId: 1 });
      declaracionModel.findAll.mockResolvedValue([]);
      await expect(servicio.pdfAclaracion(30)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(declaranet.documentoAclaracion).not.toHaveBeenCalled();
    });
  });
});
