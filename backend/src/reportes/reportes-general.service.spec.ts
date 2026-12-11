import { getModelToken } from '@nestjs/sequelize';
import { Test } from '@nestjs/testing';
import * as XLSX from 'xlsx-js-style';
import { Declaracion } from '../database/models/declaracion.model';
import { EnvioCorreo } from '../database/models/envio-correo.model';
import { ServidorPublico } from '../database/models/servidor-publico.model';
import { User } from '../database/models/user.model';
import { TipoMovimientoMcg } from '../database/models/tipo-movimiento-mcg.model';
import { ExcelService } from '../documentos/excel.service';
import { hoyMexico, sumarDias } from '../common/fechas';
import { COLUMNAS_GENERAL, tipoDeclaracion } from './general';
import { ReportesService } from './reportes.service';

const ENCABEZADOS_GENERAL = [
  'NOMBRE',
  'APELLIDO PATERNO',
  'APELLIDO MATERNO',
  'CURP',
  'RFC',
  'CARGO',
  'DEPENDENCIA',
  'DIRECCION',
  'DEPARTAMENTO',
  'NIVEL CARGO',
  'CORREO',
  'TELEFONO',
  'T. DE MOVIMIENTO',
  'F. DE MOVIMIENTO',
  'TIPO DECLARACION',
  'ENVÍO',
  'ESTADO DEL SP',
  'ESTATUS',
];

const HOY = hoyMexico();

const servidor = (id: number, extra: Record<string, unknown> = {}) => ({
  id,
  nombre: 'Ana',
  primerApellido: 'Ruiz',
  segundoApellido: 'Gómez',
  curp: 'abcd800101hmcxxx01',
  rfc: 'ruga800101',
  homoclave: 'ab1',
  cargo: 'Jefa',
  nivelCargo: '25-1',
  presentaVersionLarga: false,
  dependencia: { nombre: 'Dep' },
  direccion: { nombre: 'Dir' },
  departamento: { nombre: 'Depto' },
  usuario: null,
  ...extra,
});

const declaracion = (id: number, extra: Record<string, unknown> = {}) => ({
  id,
  servidorPublicoId: 1,
  tipoMovimientoId: 1,
  fechaDeclaracion: '2026-01-01',
  fechaEnvio: null,
  obligado: true,
  telefonoPersonal: null,
  ...extra,
});

const leer = (buffer: Buffer) => {
  const libro = XLSX.read(buffer, { type: 'buffer' });
  return XLSX.utils.sheet_to_json<unknown[]>(
    libro.Sheets[libro.SheetNames[0]],
    { header: 1, defval: '' },
  );
};

describe('ReportesService.general', () => {
  let servicio: ReportesService;
  const servidorModel = { findAll: jest.fn() };
  const tipoMovimientoModel = { findAll: jest.fn() };
  const declaracionModel = { findAll: jest.fn() };
  const userModel = { findAll: jest.fn() };

  const params = {
    dependenciaId: 4 as number | null,
    fechaInicio: '2026-01-01',
    fechaFin: '2026-06-30',
    tipoMovimientoId: 1,
    enviados: true,
  };
  const consultaServidores = () =>
    (servidorModel.findAll.mock.calls as unknown[][])[0][0] as {
      where: Record<string, unknown>;
    };
  const consultaDeclaraciones = () =>
    (declaracionModel.findAll.mock.calls as unknown[][])[0][0] as {
      where: Record<string, unknown>;
      order: unknown;
    };

  beforeEach(async () => {
    jest.resetAllMocks();
    // Sin servidores de prueba, salvo que el caso lo indique.
    userModel.findAll.mockResolvedValue([]);
    tipoMovimientoModel.findAll.mockResolvedValue([
      { id: 1, valor: 'INGRESO' },
      { id: 3, valor: 'MODIFICACION' },
    ]);
    const modulo = await Test.createTestingModule({
      providers: [
        ReportesService,
        ExcelService,
        { provide: getModelToken(ServidorPublico), useValue: servidorModel },
        {
          provide: getModelToken(TipoMovimientoMcg),
          useValue: tipoMovimientoModel,
        },
        {
          provide: getModelToken(EnvioCorreo),
          useValue: { findAll: jest.fn() },
        },
        {
          provide: getModelToken(Declaracion, 'declaranet'),
          useValue: declaracionModel,
        },
        { provide: getModelToken(User), useValue: userModel },
      ],
    }).compile();
    servicio = modulo.get(ReportesService);
  });

  it('las 18 columnas van en el orden del sistema anterior', () => {
    expect(COLUMNAS_GENERAL.map((c) => c.encabezado)).toEqual(
      ENCABEZADOS_GENERAL,
    );
  });

  it('enviados: filtra por fecha de envío y por la dependencia elegida', async () => {
    servidorModel.findAll.mockResolvedValue([servidor(1)]);
    declaracionModel.findAll.mockResolvedValue([]);
    await servicio.general(params);

    expect(consultaServidores().where).toEqual({ tipoDependenciaId: 4 });
    const { where, order } = consultaDeclaraciones();
    expect(where.servidorPublicoId).toEqual([1]);
    expect(where.tipoMovimientoId).toBe(1);
    expect(Object.getOwnPropertySymbols(where.obligado as object)).toHaveLength(
      1,
    );
    expect(where.fechaEnvio).toBeDefined();
    expect(where.fechaEnvio).not.toBeNull();
    expect(where).not.toHaveProperty('fechaDeclaracion');
    expect(order).toEqual([['id', 'ASC']]);
  });

  it('no enviados: fecha de declaración en el rango y sin fecha de envío', async () => {
    servidorModel.findAll.mockResolvedValue([servidor(1)]);
    declaracionModel.findAll.mockResolvedValue([]);
    await servicio.general({ ...params, enviados: false });

    const { where } = consultaDeclaraciones();
    expect(where.fechaEnvio).toBeNull();
    expect(where.fechaDeclaracion).toBeDefined();
  });

  it('todas las dependencias: no filtra los servidores por dependencia', async () => {
    servidorModel.findAll.mockResolvedValue([servidor(1)]);
    declaracionModel.findAll.mockResolvedValue([]);
    await servicio.general({ ...params, dependenciaId: null });

    expect(consultaServidores().where).toEqual({});
  });

  it('no incluye a los servidores públicos de prueba', async () => {
    userModel.findAll.mockResolvedValue([
      { servidorPublicoId: 2, email: 'p@example.org' },
    ]);
    servidorModel.findAll.mockResolvedValue([servidor(1), servidor(2)]);
    declaracionModel.findAll.mockResolvedValue([]);
    await servicio.general(params);

    expect(consultaDeclaraciones().where.servidorPublicoId).toEqual([1]);
  });

  it('sin servidores no consulta declaraciones y trae solo encabezados', async () => {
    servidorModel.findAll.mockResolvedValue([]);
    const filas = leer(await servicio.general(params));
    expect(declaracionModel.findAll).not.toHaveBeenCalled();
    expect(filas).toEqual([ENCABEZADOS_GENERAL]);
  });

  it('arma los valores: Sin Correo, Sin telefono, ENVIADA EL y tipo de declaración', async () => {
    servidorModel.findAll.mockResolvedValue([
      servidor(1),
      servidor(2, {
        nivelCargo: '10-1',
        usuario: { email: 'ana@correo.mx' },
      }),
    ]);
    const viejo = sumarDias(HOY, -100);
    declaracionModel.findAll.mockResolvedValue([
      declaracion(1, {
        servidorPublicoId: 1,
        fechaDeclaracion: viejo,
        fechaEnvio: sumarDias(viejo, 90),
      }),
      declaracion(2, {
        servidorPublicoId: 2,
        tipoMovimientoId: 3,
        fechaDeclaracion: viejo,
        obligado: false,
        telefonoPersonal: '7221234567',
      }),
      declaracion(3, { servidorPublicoId: 99 }), // sin servidor: se omite
    ]);

    const filas = leer(await servicio.general(params));

    expect(filas[0]).toEqual(ENCABEZADOS_GENERAL);
    expect(filas).toHaveLength(3);
    expect(filas[1]).toEqual([
      'ANA',
      'RUIZ',
      'GÓMEZ',
      'ABCD800101HMCXXX01',
      'RUGA800101AB1',
      'JEFA',
      'DEP',
      'DIR',
      'DEPTO',
      '25-1',
      'Sin Correo',
      'Sin telefono',
      'INGRESO',
      viejo,
      'DECLARACION COMPLETA',
      `ENVIADA EL: ${sumarDias(viejo, 90)}`,
      'OBLIGADO',
      'ENVIO EXTEMPORANEO',
    ]);
    expect(filas[2].slice(9)).toEqual([
      '10-1',
      'ana@correo.mx',
      '7221234567',
      'MODIFICACION',
      viejo,
      'DECLARACION SIMPLIFICADA',
      'SIN ENVIO',
      'NO OBLIGADO',
      'OMISO',
    ]);
  });

  it('ENVIO EN TIEMPO sale sin espacio final', async () => {
    servidorModel.findAll.mockResolvedValue([servidor(1)]);
    declaracionModel.findAll.mockResolvedValue([
      declaracion(1, {
        fechaDeclaracion: '2026-01-01',
        fechaEnvio: '2026-01-05',
      }),
    ]);
    const filas = leer(await servicio.general(params));
    expect(filas[1][17]).toBe('ENVIO EN TIEMPO');
  });

  it('carga los tipos de movimiento una sola vez', async () => {
    servidorModel.findAll.mockResolvedValue([servidor(1)]);
    declaracionModel.findAll.mockResolvedValue([
      declaracion(1),
      declaracion(2),
      declaracion(3),
    ]);
    await servicio.general(params);
    expect(tipoMovimientoModel.findAll).toHaveBeenCalledTimes(1);
  });
});

describe('ReportesService.noObligados', () => {
  let servicio: ReportesService;
  const servidorModel = { findAll: jest.fn() };
  const tipoMovimientoModel = { findAll: jest.fn() };
  const declaracionModel = { findAll: jest.fn() };
  const userModel = { findAll: jest.fn() };

  const params = {
    dependenciaId: 4 as number | null,
    fechaInicio: '2026-01-01',
    fechaFin: '2026-06-30',
    tipoMovimientoId: 2,
  };
  const consultaDeclaraciones = () =>
    (declaracionModel.findAll.mock.calls as unknown[][])[0][0] as {
      where: Record<string, unknown>;
    };

  beforeEach(async () => {
    jest.resetAllMocks();
    // Sin servidores de prueba, salvo que el caso lo indique.
    userModel.findAll.mockResolvedValue([]);
    tipoMovimientoModel.findAll.mockResolvedValue([
      { id: 2, valor: 'CONCLUSION' },
    ]);
    const modulo = await Test.createTestingModule({
      providers: [
        ReportesService,
        ExcelService,
        { provide: getModelToken(ServidorPublico), useValue: servidorModel },
        {
          provide: getModelToken(TipoMovimientoMcg),
          useValue: tipoMovimientoModel,
        },
        {
          provide: getModelToken(EnvioCorreo),
          useValue: { findAll: jest.fn() },
        },
        {
          provide: getModelToken(Declaracion, 'declaranet'),
          useValue: declaracionModel,
        },
        { provide: getModelToken(User), useValue: userModel },
      ],
    }).compile();
    servicio = modulo.get(ReportesService);
  });

  it('filtra no obligados, por fecha de declaración, sin filtrar por envío', async () => {
    servidorModel.findAll.mockResolvedValue([servidor(1)]);
    declaracionModel.findAll.mockResolvedValue([]);
    await servicio.noObligados(params);

    expect(
      (servidorModel.findAll.mock.calls as unknown[][])[0][0],
    ).toMatchObject({ where: { tipoDependenciaId: 4 } });
    const { where } = consultaDeclaraciones();
    expect(where.servidorPublicoId).toEqual([1]);
    expect(where.tipoMovimientoId).toBe(2);
    expect(where.obligado).toBe(false);
    expect(where.fechaDeclaracion).toBeDefined();
    expect(where).not.toHaveProperty('fechaEnvio');
  });

  it('todas las dependencias: no filtra los servidores', async () => {
    servidorModel.findAll.mockResolvedValue([servidor(1)]);
    declaracionModel.findAll.mockResolvedValue([]);
    await servicio.noObligados({ ...params, dependenciaId: null });
    expect(
      (servidorModel.findAll.mock.calls as unknown[][])[0][0],
    ).toMatchObject({ where: {} });
  });

  it('sin servidores no consulta declaraciones y trae solo encabezados', async () => {
    servidorModel.findAll.mockResolvedValue([]);
    const filas = leer(await servicio.noObligados(params));
    expect(declaracionModel.findAll).not.toHaveBeenCalled();
    expect(filas).toEqual([ENCABEZADOS_GENERAL]);
  });

  it('genera las 18 columnas con NO OBLIGADO, enviadas o no', async () => {
    servidorModel.findAll.mockResolvedValue([servidor(1)]);
    declaracionModel.findAll.mockResolvedValue([
      declaracion(1, {
        tipoMovimientoId: 2,
        obligado: false,
        fechaDeclaracion: '2026-01-01',
        fechaEnvio: '2026-01-05',
      }),
      declaracion(2, {
        tipoMovimientoId: 2,
        obligado: false,
        fechaDeclaracion: '2026-01-02',
      }),
    ]);
    const filas = leer(await servicio.noObligados(params));
    expect(filas[0]).toEqual(ENCABEZADOS_GENERAL);
    expect(filas).toHaveLength(3);
    expect(filas[1][12]).toBe('CONCLUSION');
    expect(filas[1][15]).toBe('ENVIADA EL: 2026-01-05');
    expect(filas[1][16]).toBe('NO OBLIGADO');
    expect(filas[2][15]).toBe('SIN ENVIO');
    expect(filas[2][16]).toBe('NO OBLIGADO');
  });
});

describe('tipoDeclaracion', () => {
  it.each([
    ['10-1', false, 'DECLARACION SIMPLIFICADA'],
    ['24-3', false, 'DECLARACION SIMPLIFICADA'],
    ['44-1', false, 'DECLARACION SIMPLIFICADA'],
    ['45-2', false, 'DECLARACION SIMPLIFICADA'],
    ['25-1', false, 'DECLARACION COMPLETA'],
    ['25-1', true, 'DECLARACION SIMPLIFICADA'],
    ['46-1', false, 'DECLARACION COMPLETA'],
    [' 30-2', false, 'DECLARACION COMPLETA'],
    ['AB', false, 'DECLARACION COMPLETA'],
    ['', true, 'DECLARACION SIMPLIFICADA'],
    [null, false, 'DECLARACION COMPLETA'],
  ])('%s (versión larga: %s) es %s', (nivel, larga, esperado) => {
    expect(tipoDeclaracion(nivel, larga)).toBe(esperado);
  });
});

describe('ReportesService.dependencias', () => {
  let servicio: ReportesService;
  const servidorModel = { findAll: jest.fn() };
  const tipoMovimientoModel = { findAll: jest.fn() };
  const declaracionModel = { findAll: jest.fn() };
  const userModel = { findAll: jest.fn() };

  const params = {
    dependenciaId: 10 as number | null,
    fechaInicio: '2026-01-01',
    fechaFin: '2026-06-30',
    tipoMovimientoId: 1 as number | null,
  };
  const srv = (id: number, depId: number, nombre: string) => ({
    id,
    tipoDependenciaId: depId,
    dependencia: { nombre },
  });
  const consultaDeclaraciones = () =>
    (declaracionModel.findAll.mock.calls as unknown[][])[0][0] as {
      where: Record<string | symbol, unknown>;
    };

  beforeEach(async () => {
    jest.resetAllMocks();
    // Sin servidores de prueba, salvo que el caso lo indique.
    userModel.findAll.mockResolvedValue([]);
    tipoMovimientoModel.findAll.mockResolvedValue([
      { id: 1, valor: 'INGRESO' },
      { id: 2, valor: 'REINGRESO' },
      { id: 3, valor: 'MODIFICACION' },
      { id: 4, valor: 'CONCLUSION' },
    ]);
    const modulo = await Test.createTestingModule({
      providers: [
        ReportesService,
        ExcelService,
        { provide: getModelToken(ServidorPublico), useValue: servidorModel },
        {
          provide: getModelToken(TipoMovimientoMcg),
          useValue: tipoMovimientoModel,
        },
        {
          provide: getModelToken(EnvioCorreo),
          useValue: { findAll: jest.fn() },
        },
        {
          provide: getModelToken(Declaracion, 'declaranet'),
          useValue: declaracionModel,
        },
        { provide: getModelToken(User), useValue: userModel },
      ],
    }).compile();
    servicio = modulo.get(ReportesService);
  });

  it('un movimiento: una fila por dependencia con enviado, sin envío, total y totales', async () => {
    servidorModel.findAll.mockResolvedValue([
      srv(1, 10, 'Salud'),
      srv(2, 10, 'Salud'),
    ]);
    declaracionModel.findAll.mockResolvedValue([
      declaracion(1, { servidorPublicoId: 1, fechaEnvio: '2026-02-01' }),
      declaracion(2, { servidorPublicoId: 2, fechaDeclaracion: '2026-03-01' }),
    ]);
    const r = await servicio.dependencias(params);

    expect(r.filas).toEqual([
      {
        dependenciaId: 10,
        dependencia: 'SALUD',
        tipoMovimientoId: 1,
        movimiento: 'INGRESO',
        total: 2,
        fechaInicio: '2026-01-01',
        fechaFin: '2026-06-30',
        enviado: 1,
        sinEnvio: 1,
      },
    ]);
    expect([r.total, r.totalEnviados, r.totalSinEnvio]).toEqual([2, 1, 1]);
  });

  it('no cuenta a los servidores públicos de prueba', async () => {
    userModel.findAll.mockResolvedValue([
      { servidorPublicoId: 2, email: 'p@example.com' },
    ]);
    servidorModel.findAll.mockResolvedValue([
      srv(1, 10, 'Salud'),
      srv(2, 10, 'Salud'),
    ]);
    declaracionModel.findAll.mockResolvedValue([
      declaracion(1, { servidorPublicoId: 1, fechaEnvio: '2026-02-01' }),
    ]);
    const r = await servicio.dependencias(params);

    expect(consultaDeclaraciones().where.servidorPublicoId).toEqual([1]);
    expect(r.total).toBe(1);
  });

  it('consulta solo obligados, el movimiento elegido y envío o declaración sin envío en el rango', async () => {
    servidorModel.findAll.mockResolvedValue([srv(1, 10, 'Salud')]);
    declaracionModel.findAll.mockResolvedValue([]);
    await servicio.dependencias(params);

    const { where } = consultaDeclaraciones();
    expect(where.servidorPublicoId).toEqual([1]);
    expect(where.tipoMovimientoId).toEqual([1]);
    expect(Object.getOwnPropertySymbols(where.obligado as object)).toHaveLength(
      1,
    );
    const o = where[Object.getOwnPropertySymbols(where)[0]] as Record<
      string,
      unknown
    >[];
    expect(o).toHaveLength(2);
    expect(o[0].fechaEnvio).toBeDefined();
    expect(o[1].fechaEnvio).toBeNull();
    expect(o[1].fechaDeclaracion).toBeDefined();
  });

  it('TODOS los movimientos: 1 a 4 (nunca 5), una fila por dependencia y movimiento', async () => {
    servidorModel.findAll.mockResolvedValue([srv(1, 10, 'Salud')]);
    declaracionModel.findAll.mockResolvedValue([
      declaracion(1, {
        servidorPublicoId: 1,
        tipoMovimientoId: 3,
        fechaEnvio: '2026-02-01',
      }),
      declaracion(2, {
        servidorPublicoId: 1,
        tipoMovimientoId: 4,
        fechaDeclaracion: '2026-03-01',
      }),
    ]);
    const r = await servicio.dependencias({
      ...params,
      tipoMovimientoId: null,
    });

    expect(consultaDeclaraciones().where.tipoMovimientoId).toEqual([
      1, 2, 3, 4,
    ]);
    expect(
      r.filas.map((f) => [
        f.tipoMovimientoId,
        f.movimiento,
        f.enviado,
        f.sinEnvio,
      ]),
    ).toEqual([
      [1, 'INGRESO', 0, 0],
      [2, 'REINGRESO', 0, 0],
      [3, 'MODIFICACION', 1, 0],
      [4, 'CONCLUSION', 0, 1],
    ]);
    expect([r.total, r.totalEnviados, r.totalSinEnvio]).toEqual([2, 1, 1]);
  });

  it('TODAS: no filtra servidores, ordena por nombre y omite dependencias sin servidores', async () => {
    servidorModel.findAll.mockResolvedValue([
      srv(1, 20, 'Obras'),
      srv(2, 10, 'Agua'),
    ]);
    declaracionModel.findAll.mockResolvedValue([]);
    const r = await servicio.dependencias({ ...params, dependenciaId: null });

    const consulta = (
      servidorModel.findAll.mock.calls as unknown[][]
    )[0][0] as {
      where: unknown;
    };
    expect(consulta.where).toEqual({});
    expect(r.filas.map((f) => f.dependencia)).toEqual(['AGUA', 'OBRAS']);
  });

  it('TODOS: un servidor con envíos de dos movimientos cuenta en cada uno', async () => {
    servidorModel.findAll.mockResolvedValue([srv(1, 10, 'Salud')]);
    declaracionModel.findAll.mockResolvedValue([
      declaracion(8, { tipoMovimientoId: 4, fechaEnvio: '2026-05-01' }),
      declaracion(3, { tipoMovimientoId: 1, fechaEnvio: '2026-02-01' }),
    ]);
    const r = await servicio.dependencias({
      ...params,
      tipoMovimientoId: null,
    });
    expect(r.filas.map((f) => f.enviado)).toEqual([1, 0, 0, 1]);
    expect(r.totalEnviados).toBe(2);
  });

  it('sin servidores no consulta declaraciones y devuelve todo en cero', async () => {
    servidorModel.findAll.mockResolvedValue([]);
    const r = await servicio.dependencias(params);
    expect(declaracionModel.findAll).not.toHaveBeenCalled();
    expect(r).toEqual({
      filas: [],
      total: 0,
      totalEnviados: 0,
      totalSinEnvio: 0,
    });
  });
});
