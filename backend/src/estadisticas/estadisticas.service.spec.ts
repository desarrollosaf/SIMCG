import 'reflect-metadata';
import { getModelToken } from '@nestjs/sequelize';
import { Test } from '@nestjs/testing';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Op } from 'sequelize';
import { Declaracion } from '../database/models/declaracion.model';
import { EnvioCorreo } from '../database/models/envio-correo.model';
import { Folio } from '../database/models/folio.model';
import { ServidorPublico } from '../database/models/servidor-publico.model';
import { User } from '../database/models/user.model';
import { EstadisticasDto } from '../reportes/dto/reportes.dto';
import { EstadisticasService } from './estadisticas.service';

describe('EstadisticasService', () => {
  let servicio: EstadisticasService;
  const servidorModel = { findAll: jest.fn() };
  const envioCorreoModel = { findAll: jest.fn() };
  const folioModel = { findAll: jest.fn() };
  const userModel = { findAll: jest.fn() };
  const declaracionModel = { findAll: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    const modulo = await Test.createTestingModule({
      providers: [
        EstadisticasService,
        { provide: getModelToken(ServidorPublico), useValue: servidorModel },
        { provide: getModelToken(EnvioCorreo), useValue: envioCorreoModel },
        { provide: getModelToken(Folio), useValue: folioModel },
        { provide: getModelToken(User), useValue: userModel },
        {
          provide: getModelToken(Declaracion, 'declaranet'),
          useValue: declaracionModel,
        },
      ],
    }).compile();
    servicio = modulo.get(EstadisticasService);
    servidorModel.findAll.mockResolvedValue([{ id: 1 }, { id: 2 }]);
    userModel.findAll.mockResolvedValue([]);
    declaracionModel.findAll.mockResolvedValue([]);
    folioModel.findAll.mockResolvedValue([]);
    envioCorreoModel.findAll.mockResolvedValue([]);
  });

  it('excluye a los servidores de prueba de declaraciones y oficios', async () => {
    userModel.findAll.mockResolvedValue([
      { servidorPublicoId: '2', email: 'x@example.com' },
      { servidorPublicoId: 1, email: 'algoexample@yahoo.com.mx' },
    ]);
    await servicio.generar('2025-01-01', '2025-12-31');

    const decl = (
      declaracionModel.findAll.mock.calls as [
        { where: Record<string, unknown> },
      ][]
    )[0][0];
    expect(decl.where.servidorPublicoId).toEqual([1]);

    const correo = (
      envioCorreoModel.findAll.mock.calls as [
        { where: Record<string, unknown> },
      ][]
    )[0][0];
    expect(correo.where.servidorPublicoId).toEqual({ [Op.notIn]: [2] });

    const folio = (
      folioModel.findAll.mock.calls as [{ where: Record<symbol, unknown[]> }][]
    )[0][0];
    expect(Object.getOwnPropertySymbols(folio.where)[0]).toBeDefined();
    expect(
      folio.where[Object.getOwnPropertySymbols(folio.where)[0]].length,
    ).toBe(2);
  });

  it('sin servidores de prueba no agrega condiciones de exclusión', async () => {
    await servicio.generar('2025-01-01', '2025-12-31');
    const correo = (
      envioCorreoModel.findAll.mock.calls as [
        { where: Record<string, unknown> },
      ][]
    )[0][0];
    expect(correo.where.servidorPublicoId).toBeUndefined();
    const folio = (
      folioModel.findAll.mock.calls as [{ where: Record<symbol, unknown[]> }][]
    )[0][0];
    expect(
      folio.where[Object.getOwnPropertySymbols(folio.where)[0]].length,
    ).toBe(1);
  });

  it('cuenta solo declaraciones de servidores del padrón, sin intereses y por fecha de declaración', async () => {
    declaracionModel.findAll.mockResolvedValue([
      { tipoMovimientoId: '1', obligado: 1, conEnvio: '1', total: '10' },
      { tipoMovimientoId: '1', obligado: 1, conEnvio: '0', total: '2' },
      { tipoMovimientoId: '3', obligado: 0, conEnvio: '1', total: '4' },
    ]);
    const r = await servicio.generar('2025-01-01', '2025-12-31');

    const opciones = (
      declaracionModel.findAll.mock.calls as [
        { where: Record<string, unknown> },
      ][]
    )[0][0];
    expect(opciones.where.servidorPublicoId).toEqual([1, 2]);
    expect(opciones.where.tipoMovimientoId).toEqual([1, 2, 3, 4]);
    expect(
      Object.getOwnPropertySymbols(opciones.where.fechaDeclaracion),
    ).toHaveLength(1);
    expect(r.movimientos[0]).toMatchObject({
      presentaron: 10,
      noPresentaron: 2,
      total: 12,
    });
    expect(r.totalObligados).toBe(12);
    expect(r.noObligados).toEqual({
      presentaron: 4,
      noPresentaron: 0,
      total: 4,
    });
  });

  it('sin servidores en el padrón no consulta declaraciones', async () => {
    servidorModel.findAll.mockResolvedValue([]);
    const r = await servicio.generar('2025-01-01', '2025-12-31');
    expect(declaracionModel.findAll).not.toHaveBeenCalled();
    expect(r.totalObligados).toBe(0);
  });

  it('suma los folios viejos y los oficios generados en SIMCG por tipo', async () => {
    folioModel.findAll.mockResolvedValue([
      { tipo: 2, total: '1' },
      { tipo: 3, total: '2' },
    ]);
    envioCorreoModel.findAll.mockResolvedValue([
      { tipo: 1, total: '5' },
      { tipo: 2, total: '30' },
    ]);
    const r = await servicio.generar('2021-01-01', '2026-12-31');
    expect(r.oficios).toEqual({ preventivo: 6, omiso: 32 });
  });

  it('sin oficios devuelve ceros', async () => {
    const r = await servicio.generar('2025-01-01', '2025-12-31');
    expect(r.oficios).toEqual({ preventivo: 0, omiso: 0 });
  });
});

describe('EstadisticasDto', () => {
  const validar = async (datos: Record<string, unknown>) => {
    const lista = await validate(plainToInstance(EstadisticasDto, datos));
    return lista.map((e) => e.property);
  };

  it('acepta un rango válido', async () => {
    expect(
      await validar({ fecha_inicio: '2025-01-01', fecha_fin: '2025-12-31' }),
    ).toEqual([]);
  });

  it('rechaza fechas faltantes o inexistentes', async () => {
    expect(await validar({})).toEqual(['fecha_inicio', 'fecha_fin']);
    expect(
      await validar({ fecha_inicio: '2025-02-31', fecha_fin: '2025-12-31' }),
    ).toEqual(['fecha_inicio']);
  });

  it('rechaza fecha de término anterior a la de inicio', async () => {
    expect(
      await validar({ fecha_inicio: '2025-06-01', fecha_fin: '2025-05-31' }),
    ).toEqual(['fecha_fin']);
  });
});
