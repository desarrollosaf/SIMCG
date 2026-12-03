import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Op } from 'sequelize';
import { ExcelService } from '../documentos/excel.service';
import {
  MovimientosUsuariosService,
  fechaHoraExcel,
  textoCambios,
} from './movimientos-usuarios.service';
import {
  FiltrosAuditoriaDto,
  ListarAuditoriaDto,
} from './dto/movimientos-usuarios.dto';
import { LugaresService } from './lugares.service';
import {
  TIPO_DECLARACION,
  TIPO_SERVIDOR,
  TIPO_USUARIO,
} from '../auditoria/tipos';

interface Cond {
  [clave: symbol]: Cond[];
}

interface ConsultaFalsa {
  where: Cond;
  group?: string[];
  order?: unknown[];
  offset?: number;
  limit?: number;
}

const modeloVacio = () => ({ findAll: jest.fn().mockResolvedValue([]) });

describe('MovimientosUsuariosService', () => {
  const auditModel = { findOne: jest.fn(), findAll: jest.fn() };
  const userModel = modeloVacio();
  const servidorModel = modeloVacio();
  const activityLogModel = modeloVacio();
  const dependenciaModel = modeloVacio();
  const direccionModel = modeloVacio();
  const departamentoModel = modeloVacio();
  const tipoMovimientoModel = modeloVacio();
  const declaracionModel = modeloVacio();
  const estatusModel = modeloVacio();
  const motivoModel = modeloVacio();
  const lugares = {
    catalogo: jest.fn().mockResolvedValue([]),
    resolver: jest.fn((ip: string | null) =>
      Promise.resolve(ip === '2.2.2.2' ? 'SAF' : 'Desconocido'),
    ),
  };
  const excel = { generar: jest.fn().mockReturnValue(Buffer.from('xlsx')) };
  let servicio: MovimientosUsuariosService;

  const registro = (extra: Record<string, unknown> = {}) => ({
    id: 5,
    auditableType: TIPO_SERVIDOR,
    auditableId: 30,
    event: 'updated',
    userId: 8,
    createdAt: new Date('2026-11-18T00:23:06Z'),
    ipAddress: '2.2.2.2',
    oldValues: '{"cargo":"A","tipo_dependencia":2}',
    newValues: '{"cargo":"B","tipo_dependencia":3}',
    ...extra,
  });

  /** Primera llamada a findAll con group = página de movimientos; las demás, los registros. */
  const simularBitacora = (grupos: string[], registros: object[]) => {
    auditModel.findOne.mockResolvedValue({ total: String(grupos.length) });
    auditModel.findAll.mockImplementation((opciones: ConsultaFalsa) =>
      Promise.resolve(
        opciones.group ? grupos.map((ids) => ({ ids })) : registros,
      ),
    );
  };

  const consultaDeGrupos = () =>
    (auditModel.findAll.mock.calls as [ConsultaFalsa][]).find(
      ([o]) => o.group,
    )![0];

  beforeEach(() => {
    jest.clearAllMocks();
    for (const m of [
      userModel,
      servidorModel,
      activityLogModel,
      dependenciaModel,
      direccionModel,
      departamentoModel,
      tipoMovimientoModel,
      declaracionModel,
      estatusModel,
      motivoModel,
    ]) {
      m.findAll.mockResolvedValue([]);
    }
    servicio = new MovimientosUsuariosService(
      auditModel as never,
      userModel as never,
      servidorModel as never,
      activityLogModel as never,
      dependenciaModel as never,
      direccionModel as never,
      departamentoModel as never,
      tipoMovimientoModel as never,
      declaracionModel as never,
      estatusModel as never,
      motivoModel as never,
      lugares as unknown as LugaresService,
      excel as unknown as ExcelService,
    );
  });

  it('arma la bitácora: frase, cambios traducidos, lugar con su IP y total de movimientos', async () => {
    simularBitacora(['5'], [registro()]);
    userModel.findAll.mockResolvedValue([
      {
        id: 8,
        name: 'x',
        servidorPublicoId: 1,
        servidor: { nombre: 'ANA', primerApellido: 'PÉREZ' },
      },
    ]);
    servidorModel.findAll.mockResolvedValue([
      {
        id: 30,
        nombre: 'JUAN',
        primerApellido: 'LÓPEZ',
        segundoApellido: 'GARCÍA',
        curp: 'LOGJ800101HMCPRN01',
      },
    ]);
    dependenciaModel.findAll.mockResolvedValue([
      { get: (k: string) => ({ id: 2, nombre: 'FINANZAS' })[k] },
      { get: (k: string) => ({ id: 3, nombre: 'SALUD' })[k] },
    ]);

    const r = await servicio.listar(new ListarAuditoriaDto());

    expect(r.total).toBe(1);
    expect(r.filas[0]).toMatchObject({
      id: 5,
      evento: 'updated',
      accion: 'cambios',
      usuario: 'ANA PÉREZ',
      frase: 'Ana Pérez cambió 2 datos de JUAN LÓPEZ GARCÍA',
      sujeto: { nombre: 'JUAN LÓPEZ GARCÍA', curp: 'LOGJ800101HMCPRN01' },
      lugar: 'SAF',
      ip: '2.2.2.2',
      fecha: '2026-11-18T00:23:06.000Z',
      cambios: [
        { campo: 'Cargo', antes: 'A', despues: 'B' },
        { campo: 'Dependencia', antes: 'FINANZAS', despues: 'SALUD' },
      ],
    });
  });

  it('une en un solo movimiento los registros del mismo usuario, sujeto y segundo', async () => {
    simularBitacora(
      ['2,1'],
      [
        registro({
          id: 1,
          oldValues: '{"presenta_version_larga":true}',
          newValues: '{"presenta_version_larga":false}',
        }),
        registro({
          id: 2,
          oldValues: '{"cargo":"A"}',
          newValues: '{"cargo":"B"}',
        }),
      ],
    );
    const r = await servicio.listar(new ListarAuditoriaDto());
    expect(r.filas).toHaveLength(1);
    expect(r.filas[0].ids).toEqual([1, 2]);
    expect(r.filas[0].frase).toContain('cambió 2 datos');
  });

  it('la declaración se resuelve a su servidor público', async () => {
    simularBitacora(
      ['7'],
      [
        registro({
          id: 7,
          auditableType: TIPO_DECLARACION,
          auditableId: 99,
          oldValues: '{"obligado":1,"motivo_no_obligado_id":null}',
          newValues: '{"obligado":0,"motivo_no_obligado_id":"1"}',
        }),
      ],
    );
    declaracionModel.findAll.mockResolvedValue([
      { id: 99, servidorPublicoId: 30, tipoMovimientoId: 1 },
    ]);
    servidorModel.findAll.mockResolvedValue([
      { id: 30, nombre: 'JUAN', primerApellido: 'LÓPEZ', curp: 'C' },
    ]);
    const r = await servicio.listar(new ListarAuditoriaDto());
    expect(r.filas[0].frase).toBe(
      'Un usuario desconocido cambió 2 datos de la declaración inicial de JUAN LÓPEZ',
    );
  });

  it('siempre excluye al usuario 1 y a los movimientos sin usuario; agrupa y ordena por fecha desc', async () => {
    simularBitacora([], []);
    await servicio.listar({ inicio: 20, limite: 10 });
    const consulta = consultaDeGrupos();
    expect(consulta.where[Op.and][0]).toEqual({
      userId: { [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: 1 }] },
    });
    expect(consulta.group).toEqual([
      'user_id',
      'auditable_type',
      'auditable_id',
      'event',
      'created_at',
    ]);
    expect(consulta.offset).toBe(20);
    expect(consulta.limit).toBe(10);
  });

  it('aplica periodo, tipo de acción y usuario', async () => {
    simularBitacora([], []);
    await servicio.listar({
      desde: '2026-11-01',
      hasta: '2026-11-30',
      accion: 'accesos',
      usuarioId: 4,
    });
    expect(consultaDeGrupos().where[Op.and]).toEqual(
      expect.arrayContaining([
        { createdAt: { [Op.gte]: '2026-11-01 00:00:00' } },
        { createdAt: { [Op.lte]: '2026-11-30 23:59:59' } },
        { event: ['access_granted', 'access_revoked', 'role_changed'] },
        { userId: 4 },
      ]),
    );
  });

  it('la búsqueda numérica incluye el folio', async () => {
    simularBitacora([], []);
    await servicio.listar({ buscar: '25551' });
    const condiciones = consultaDeGrupos().where[Op.and];
    const busqueda = condiciones[1][Op.or];
    expect(busqueda).toEqual(expect.arrayContaining([{ auditableId: 25551 }]));
  });

  it('filtra por servidor público afectado: su registro, sus declaraciones y su usuario', async () => {
    simularBitacora([], []);
    servidorModel.findAll.mockResolvedValue([{ id: 30 }]);
    declaracionModel.findAll.mockResolvedValue([{ id: 99 }, { id: 100 }]);
    userModel.findAll.mockResolvedValue([{ id: 8 }]);
    await servicio.listar({ servidor: 'lopez' });
    const condiciones = consultaDeGrupos().where[Op.and];
    expect(condiciones[1]).toEqual({
      [Op.or]: [
        { auditableType: TIPO_SERVIDOR, auditableId: [30] },
        { auditableType: TIPO_DECLARACION, auditableId: [99, 100] },
        { auditableType: TIPO_USUARIO, auditableId: [8] },
      ],
    });
  });

  it('un servidor público que no existe no deja pasar ningún movimiento', async () => {
    simularBitacora([], []);
    servidorModel.findAll.mockResolvedValue([]);
    await servicio.listar({ servidor: 'nadie' });
    expect(consultaDeGrupos().where[Op.and][1]).toEqual({ id: 0 });
  });

  it('excel: una fila por movimiento con servidor, CURP, cambios, lugar e IP', async () => {
    simularBitacora(['5'], [registro()]);
    servidorModel.findAll.mockResolvedValue([
      { id: 30, nombre: 'JUAN', primerApellido: 'LÓPEZ', curp: 'LOGJ' },
    ]);
    const buffer = await servicio.excel({ accion: 'cambios' });
    expect(buffer.toString()).toBe('xlsx');
    const [hoja, columnas, filas] = excel.generar.mock.calls[0] as [
      string,
      { encabezado: string }[],
      Record<string, string>[],
    ];
    expect(hoja).toBe('Movimientos');
    expect(columnas.map((c) => c.encabezado)).toEqual([
      'Fecha',
      'Usuario',
      'Acción',
      'Servidor público',
      'CURP',
      'Cambios',
      'Lugar',
      'IP',
    ]);
    expect(filas[0]).toMatchObject({
      fecha: '17/11/2026 18:23:06',
      accion: 'Un usuario desconocido cambió 2 datos de JUAN LÓPEZ',
      servidor: 'JUAN LÓPEZ',
      curp: 'LOGJ',
      cambios: 'Cargo: A → B\nDependencia: Clave 2 → Clave 3',
      lugar: 'SAF',
      ip: '2.2.2.2',
    });
  });

  it('usuarios: lista alfabética con nombre del servidor público', async () => {
    auditModel.findAll.mockResolvedValue([{ userId: 3 }, { userId: 2 }]);
    userModel.findAll.mockResolvedValue([
      { id: 3, name: 'z', servidor: { nombre: 'ZOE', primerApellido: 'RUIZ' } },
      { id: 2, name: 'ana@x', servidor: null },
    ]);
    await expect(servicio.usuarios()).resolves.toEqual([
      { id: 2, nombre: 'ana@x' },
      { id: 3, nombre: 'ZOE RUIZ' },
    ]);
  });
});

describe('textoCambios y fechaHoraExcel', () => {
  it('altas y bajas muestran solo el valor', () => {
    expect(
      textoCambios({
        cambios: [
          { campo: 'Cargo', antes: null, despues: 'AUDITOR' },
          { campo: 'RFC', antes: 'X', despues: null },
        ],
      } as never),
    ).toBe('Cargo: AUDITOR\nRFC: X');
  });
  it('fecha en hora de México con acentos intactos', () => {
    expect(fechaHoraExcel('2026-11-18T00:23:06Z')).toBe('17/11/2026 18:23:06');
    expect(fechaHoraExcel(null)).toBe('');
  });
});

describe('FiltrosAuditoriaDto / ListarAuditoriaDto', () => {
  const validar = (datos: object) =>
    validate(plainToInstance(ListarAuditoriaDto, datos));

  it('acepta una consulta válida', async () => {
    await expect(
      validar({
        inicio: '10',
        limite: '25',
        desde: '2026-11-01',
        accion: 'documentos',
        usuarioId: '5',
        servidor: 'JUAN LOPEZ',
      }),
    ).resolves.toHaveLength(0);
  });

  it.each([
    { desde: '01/11/2026' },
    { accion: 'otro' },
    { limite: '500' },
    { usuarioId: '0' },
  ])('rechaza %j', async (datos) => {
    expect((await validar(datos)).length).toBeGreaterThan(0);
  });

  it('la exportación no pide paginación', async () => {
    const errores = await validate(
      plainToInstance(FiltrosAuditoriaDto, { accion: 'altas' }),
    );
    expect(errores).toHaveLength(0);
  });
});
