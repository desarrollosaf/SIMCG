import { BadRequestException } from '@nestjs/common';
import { getConnectionToken, getModelToken } from '@nestjs/sequelize';
import { Test } from '@nestjs/testing';
import { Op } from 'sequelize';
import * as XLSX from 'xlsx-js-style';
import { Declaracion } from '../database/models/declaracion.model';
import { ServidorPublico } from '../database/models/servidor-publico.model';
import { TipoDepartamento } from '../database/models/tipo-departamento.model';
import { TipoDependencia } from '../database/models/tipo-dependencia.model';
import { TipoDireccion } from '../database/models/tipo-direccion.model';
import { ServidoresService } from '../servidores/servidores.service';
import { CargaRegistrosService } from './carga-registros.service';
import { copiarArbolDeclaracion, deshacerCopia } from './copiar-declaracion';

jest.mock('./copiar-declaracion');

const ENCABEZADO =
  'nombre,primer_apellido,segundo_apellido,curp,rfc,homoclave,fecha_inicio,cargo,nivel_cargo,cve_issemym,dependencia_id,direccion_id,departamento_id,honorarios,tipo_movimiento,fecha_movimiento,obligado';

const BASE: Record<string, string> = {
  nombre: 'ana',
  primer_apellido: 'lopez',
  segundo_apellido: '',
  curp: 'LOXA010101MMCPXN09',
  rfc: 'LOPA010101',
  homoclave: 'AB1',
  fecha_inicio: '01/01/2025',
  cargo: 'analista',
  nivel_cargo: '25-1',
  cve_issemym: '',
  dependencia_id: '3',
  direccion_id: '7',
  departamento_id: '',
  honorarios: 'NO',
  tipo_movimiento: '1',
  fecha_movimiento: '15/01/2025',
  obligado: '',
};

const renglon = (sobre: Record<string, string> = {}) => {
  const base = { ...BASE, ...sobre };
  return ENCABEZADO.split(',')
    .map((c) => base[c])
    .join(',');
};

const archivoCsv = (texto: string) => ({
  buffer: Buffer.from(texto),
  originalname: 'servidores.csv',
  mimetype: 'text/csv',
  size: 1,
});

const csv = (...renglones: string[]) =>
  archivoCsv([ENCABEZADO, ...renglones].join('\n'));

// Archivo con solo las columnas indicadas (valores tomados de BASE o de `sobre`).
const csvCon = (columnas: string[], ...filas: Record<string, string>[]) =>
  archivoCsv(
    [
      columnas.join(','),
      ...filas.map((f) =>
        columnas.map((c) => ({ ...BASE, ...f })[c] ?? '').join(','),
      ),
    ].join('\n'),
  );

const COLUMNAS_MOVIMIENTO = [
  'curp',
  'tipo_movimiento',
  'fecha_movimiento',
  'dependencia',
  'direccion',
  'departamento',
];

describe('CargaRegistrosService', () => {
  let service: CargaRegistrosService;

  const transaction = { commit: jest.fn(), rollback: jest.fn() };
  const sequelize = { transaction: jest.fn() };
  const conexionDeclaranet = { query: jest.fn() };
  const servidorModel = { create: jest.fn(), findAll: jest.fn() };
  const declaracionModel = {
    create: jest.fn(),
    findOne: jest.fn(),
    findAll: jest.fn(),
    count: jest.fn(),
    sequelize: conexionDeclaranet,
  };
  const servidoresService = {
    validarAlta: jest.fn(),
    validarTipoMovimiento: jest.fn(),
    atributos: jest.fn((dto: object, extra: object) => ({ ...dto, ...extra })),
  };

  const modeloCatalogo = () => ({
    findAll: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
  });
  const dependenciaModel = modeloCatalogo();
  const direccionModel = modeloCatalogo();
  const departamentoModel = modeloCatalogo();

  // Servidor público que ya está en el padrón (misma persona del renglón base).
  const existente = (sobre: Record<string, unknown> = {}) => ({
    id: 10,
    nombre: 'ANA',
    primerApellido: 'LOPEZ',
    segundoApellido: null,
    curp: 'LOXA010101MMCPXN09',
    rfc: 'LOPA010101',
    homoclave: 'AB1',
    cargo: 'JEFA',
    nivelCargo: '20-1',
    cveIssemym: '111',
    tipoDependenciaId: 3,
    tipoDireccionId: 7,
    tipoDepartamentoId: 9,
    honorarios: 2,
    update: jest.fn().mockResolvedValue(undefined),
    ...sobre,
  });

  const catalogoBasico = () => {
    dependenciaModel.findAll.mockResolvedValue([
      { id: 3, nombre: 'LEGISLATURA' },
      { id: 4, nombre: 'CONTRALORIA' },
    ]);
    direccionModel.findAll.mockResolvedValue([
      { id: 7, nombre: 'DIRECCION DE FINANZAS', dependenciaId: 3 },
    ]);
    departamentoModel.findAll.mockResolvedValue([
      {
        id: 9,
        nombre: 'DEPARTAMENTO DE NOMINA',
        dependenciaId: 3,
        direccionId: 7,
      },
    ]);
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    sequelize.transaction.mockResolvedValue(transaction);
    transaction.rollback.mockResolvedValue(undefined);
    servidorModel.findAll.mockResolvedValue([]);
    declaracionModel.findAll.mockResolvedValue([]);
    declaracionModel.count.mockResolvedValue(0);
    for (const m of [dependenciaModel, direccionModel, departamentoModel]) {
      m.findAll.mockResolvedValue([]);
      m.findOne.mockResolvedValue(null);
    }
    catalogoBasico();
    servidoresService.atributos.mockImplementation(
      (dto: object, extra: object) => ({ ...dto, ...extra }),
    );
    jest.mocked(copiarArbolDeclaracion).mockResolvedValue(undefined);
    jest.mocked(deshacerCopia).mockResolvedValue(undefined);

    const modulo = await Test.createTestingModule({
      providers: [
        CargaRegistrosService,
        { provide: getConnectionToken(), useValue: sequelize },
        { provide: getModelToken(ServidorPublico), useValue: servidorModel },
        {
          provide: getModelToken(Declaracion, 'declaranet'),
          useValue: declaracionModel,
        },
        { provide: ServidoresService, useValue: servidoresService },
        {
          provide: getModelToken(TipoDependencia),
          useValue: dependenciaModel,
        },
        { provide: getModelToken(TipoDireccion), useValue: direccionModel },
        {
          provide: getModelToken(TipoDepartamento),
          useValue: departamentoModel,
        },
      ],
    }).compile();
    service = modulo.get(CargaRegistrosService);
  });

  describe('previsualizar: altas (la CURP no está en el padrón)', () => {
    it('marca como alta un renglón correcto y normaliza los datos', async () => {
      const resultado = await service.previsualizar(csv(renglon()));

      expect(resultado).toMatchObject({
        listo: true,
        total: 1,
        validas: 1,
        conErrores: 0,
        conAvisos: 0,
        altas: 1,
        movimientos: 0,
        filas: [
          {
            renglon: 2,
            curp: 'LOXA010101MMCPXN09',
            nombre: 'ANA LOPEZ',
            errores: [],
            avisos: [],
            accion: 'alta',
          },
        ],
      });
      expect(servidoresService.validarAlta).toHaveBeenCalledWith(
        expect.objectContaining({
          nombre: 'ANA',
          fechaInicio: '2025-01-01',
          fechaDeclaracion: '2025-01-15',
          honorarios: 2,
          tipoDependenciaId: 3,
          tipoDireccionId: 7,
          tipoDepartamentoId: null,
        }),
      );
      expect(servidorModel.findAll).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            [Op.or]: [
              { curp: { [Op.in]: ['LOXA010101MMCPXN09'] } },
              { rfc: { [Op.in]: ['LOPA010101'] } },
            ],
          },
        }),
      );
    });

    it('devuelve por renglón válido los datos clave con nombres del catálogo', async () => {
      const { filas } = await service.previsualizar(
        csv(renglon(), renglon({ curp: 'MALO' })),
      );

      expect(filas[0].datos).toEqual({
        cargo: 'ANALISTA',
        nivelCargo: '25-1',
        dependencia: 'LEGISLATURA',
        direccion: 'DIRECCION DE FINANZAS',
        departamento: null,
        tipoMovimiento: 'Ingreso',
        fechaMovimiento: '2025-01-15',
      });
      // Con errores también se devuelve lo que se pudo leer.
      expect(filas[1].datos).toMatchObject({
        cargo: 'ANALISTA',
        dependencia: 'LEGISLATURA',
      });
    });

    it('alta con dependencia que no se encuentra: error claro', async () => {
      const columnas = [
        'nombre',
        'primer_apellido',
        'curp',
        'rfc',
        'homoclave',
        'fecha_inicio',
        'cargo',
        'nivel_cargo',
        'dependencia',
        'honorarios',
        'tipo_movimiento',
        'fecha_movimiento',
      ];
      const r = await service.previsualizar(
        csvCon(columnas, { dependencia: 'Marcianos Unidos' }),
      );

      expect(r.filas[0].errores).toEqual([
        'No se encontró la dependencia «Marcianos Unidos»',
      ]);
      expect(r.conErrores).toBe(1);
      expect(servidoresService.validarAlta).not.toHaveBeenCalled();
    });

    it('alta con dirección y departamento desconocidos pasa con avisos y los deja vacíos', async () => {
      const columnas = [
        'nombre',
        'primer_apellido',
        'curp',
        'rfc',
        'homoclave',
        'fecha_inicio',
        'cargo',
        'nivel_cargo',
        'dependencia',
        'direccion',
        'departamento',
        'honorarios',
        'tipo_movimiento',
        'fecha_movimiento',
      ];
      const r = await service.previsualizar(
        csvCon(columnas, {
          dependencia: 'legislatura',
          direccion: 'Dir. Inexistente de Marte',
          departamento: 'Oficina Rara',
        }),
      );

      expect(r.filas[0].errores).toEqual([]);
      expect(r.filas[0].avisos).toHaveLength(2);
      expect(r.conAvisos).toBe(1);
      expect(servidoresService.validarAlta).toHaveBeenCalledWith(
        expect.objectContaining({
          tipoDependenciaId: 3,
          tipoDireccionId: null,
          tipoDepartamentoId: null,
        }),
      );
    });

    it('reporta error si la CURP no cuadra con el nombre (solo en altas)', async () => {
      const resultado = await service.previsualizar(
        csv(renglon({ curp: 'LOXJ010101MMCPXN09' })),
      );

      expect(resultado.filas[0].errores).toEqual([
        'La CURP empieza con LOXJ pero por el nombre debería ser LOXA',
      ]);
      expect(resultado.filas[0].accion).toBe('alta');
    });

    it('reporta error si el RFC y la homoclave son de otro servidor público', async () => {
      servidorModel.findAll.mockResolvedValue([
        existente({ curp: 'LOXA020202MMCPXN09' }),
      ]);

      const { filas } = await service.previsualizar(csv(renglon()));

      expect(filas[0].errores).toEqual([
        'La CURP no está en el padrón, pero el RFC y la homoclave ya pertenecen a otro servidor público (ANA LOPEZ, CURP LOXA020202MMCPXN09); revisa la CURP del archivo',
      ]);
    });

    it('reporta errores de formato en español, sin duplicar datos faltantes', async () => {
      const resultado = await service.previsualizar(
        csv(
          renglon({
            curp: 'XX',
            fecha_inicio: '31/02/2025',
            honorarios: 'tal',
          }),
          renglon({ curp: 'LOXA020202MMCPXN09', nombre: '', rfc: '' }),
        ),
      );

      const [a, b] = resultado.filas;
      expect(a.errores).toEqual(
        expect.arrayContaining([
          'La fecha de inicio no es válida (usa dd/mm/aaaa)',
          'Honorarios debe ser 1, 2, SI o NO',
          'La CURP debe tener 18 caracteres',
          'La CURP no tiene un formato válido',
        ]),
      );
      expect(a.errores.join(' ')).not.toMatch(/must|fechaInicio/);
      expect(b.errores).toEqual([
        'Falta el dato «nombre»',
        'Falta el dato «rfc»',
      ]);
      expect(resultado.conErrores).toBe(2);
      expect(servidoresService.validarAlta).not.toHaveBeenCalled();
    });

    it('acepta SI/SÍ como honorarios y fechas aaaa-mm-dd', async () => {
      await service.previsualizar(
        csv(renglon({ honorarios: 'Sí', fecha_movimiento: '2025-01-15' })),
      );
      expect(servidoresService.validarAlta).toHaveBeenCalledWith(
        expect.objectContaining({
          honorarios: 1,
          fechaDeclaracion: '2025-01-15',
        }),
      );
    });

    it('detecta el mismo RFC y homoclave en dos altas del archivo', async () => {
      const resultado = await service.previsualizar(
        csv(renglon(), renglon({ curp: 'LOXA020202MMCPXN09' })),
      );

      expect(resultado.filas.map((f) => f.errores)).toEqual([
        [],
        [
          'El RFC y la homoclave ya aparecen en «servidores.csv» renglón 2 con otra CURP',
        ],
      ]);
    });

    it('convierte los errores de BD (adscripción) en errores del renglón', async () => {
      servidoresService.validarAlta
        .mockRejectedValueOnce(
          new BadRequestException('La respuesta de honorarios no es válida'),
        )
        .mockResolvedValueOnce(undefined);

      const resultado = await service.previsualizar(
        csv(
          renglon(),
          renglon({ curp: 'LOXA020202MMCPXN09', rfc: 'ZZZZ010101' }),
        ),
      );

      expect(resultado.filas[0].errores).toEqual([
        'La respuesta de honorarios no es válida',
      ]);
      expect(resultado.filas[1].errores).toEqual([]);
    });

    it('relanza errores inesperados', async () => {
      servidoresService.validarAlta.mockRejectedValue(new Error('BD caída'));
      await expect(service.previsualizar(csv(renglon()))).rejects.toThrow(
        'BD caída',
      );
    });
  });

  describe('previsualizar: movimientos (la CURP ya está en el padrón)', () => {
    it('una CURP existente es un movimiento, aunque el nombre o la CURP no cuadren con el nombre', async () => {
      servidorModel.findAll.mockResolvedValue([existente()]);

      const resultado = await service.previsualizar(
        csv(renglon({ nombre: 'otra persona', primer_apellido: 'distinta' })),
      );

      expect(resultado).toMatchObject({
        conErrores: 0,
        movimientos: 1,
        altas: 0,
      });
      expect(resultado.filas[0]).toMatchObject({
        errores: [],
        accion: 'movimiento',
        nombre: 'ANA LOPEZ',
      });
      expect(servidoresService.validarAlta).not.toHaveBeenCalled();
      expect(servidoresService.validarTipoMovimiento).toHaveBeenCalledWith(1);
    });

    it('con RFC distinto al nuestro solo avisa y conserva el registrado', async () => {
      servidorModel.findAll.mockResolvedValue([existente()]);

      const { filas, conAvisos } = await service.previsualizar(
        csv(renglon({ rfc: 'OTRA010101', homoclave: 'ZZ9' })),
      );

      expect(filas[0].errores).toEqual([]);
      expect(filas[0].avisos).toEqual([
        'El RFC del archivo (OTRA010101) es distinto al registrado (LOPA010101); se conserva el registrado',
        'La homoclave del archivo (ZZ9) es distinta a la registrada (AB1); se conserva la registrada',
      ]);
      expect(conAvisos).toBe(1);
    });

    it('un departamento desconocido pasa con aviso y conserva la adscripción actual', async () => {
      servidorModel.findAll.mockResolvedValue([existente()]);

      const { filas, validas } = await service.previsualizar(
        csvCon(COLUMNAS_MOVIMIENTO, {
          dependencia: 'Legislatura',
          direccion: 'Dirección de Finanzas',
          departamento: 'Oficina que no existe',
        }),
      );

      expect(validas).toBe(1);
      expect(filas[0].errores).toEqual([]);
      expect(filas[0].avisos).toEqual([
        'No se encontró el departamento «Oficina que no existe» en el catálogo; se conserva la adscripción actual',
      ]);
      expect(filas[0].datos).toMatchObject({
        dependencia: 'LEGISLATURA',
        direccion: 'DIRECCION DE FINANZAS',
        departamento: 'DEPARTAMENTO DE NOMINA',
        cargo: 'JEFA',
        nivelCargo: '20-1',
      });
    });

    it('un departamento aproximado pasa con aviso y se resuelve solo', async () => {
      servidorModel.findAll.mockResolvedValue([
        existente({ tipoDepartamentoId: null }),
      ]);

      const { filas } = await service.previsualizar(
        csvCon(COLUMNAS_MOVIMIENTO, {
          dependencia: 'Legislatura',
          direccion: 'Dirección de Finanzas',
          departamento: 'Depto de Nominas',
        }),
      );

      expect(filas[0].errores).toEqual([]);
      expect(filas[0].avisos).toEqual([
        'Departamento aproximado: «Depto de Nominas» → «DEPARTAMENTO DE NOMINA»',
      ]);
      expect(filas[0].datos?.departamento).toBe('DEPARTAMENTO DE NOMINA');
    });

    it('una dependencia desconocida conserva la adscripción actual con aviso', async () => {
      servidorModel.findAll.mockResolvedValue([existente()]);

      const { filas } = await service.previsualizar(
        csvCon(COLUMNAS_MOVIMIENTO, { dependencia: 'Marcianos Unidos' }),
      );

      expect(filas[0].errores).toEqual([]);
      expect(filas[0].avisos).toEqual([
        'No se encontró la dependencia «Marcianos Unidos» en el catálogo; se conserva la adscripción actual',
      ]);
      expect(filas[0].datos).toMatchObject({
        dependencia: 'LEGISLATURA',
        direccion: 'DIRECCION DE FINANZAS',
      });
    });

    it('cargo, nivel e ISSEMYM inválidos solo avisan; vacíos se conservan', async () => {
      servidorModel.findAll.mockResolvedValue([existente()]);

      const { filas } = await service.previsualizar(
        csvCon(
          [
            'curp',
            'tipo_movimiento',
            'fecha_movimiento',
            'nivel_cargo',
            'cve_issemym',
          ],
          { nivel_cargo: 'XX', cve_issemym: 'ABC' },
        ),
      );

      expect(filas[0].errores).toEqual([]);
      expect(filas[0].avisos).toEqual([
        'El nivel del cargo «XX» no tiene el formato 00-0; se conserva el actual',
        'La clave ISSEMYM «ABC» no es válida (hasta 7 dígitos); se conserva la actual',
      ]);
      expect(filas[0].datos).toMatchObject({
        cargo: 'JEFA',
        nivelCargo: '20-1',
      });
    });

    it('un archivo solo con CURP, tipo y fecha basta para movimientos', async () => {
      servidorModel.findAll.mockResolvedValue([existente()]);

      const r = await service.previsualizar(
        csvCon(['curp', 'tipo_movimiento', 'fecha_movimiento'], {}),
      );

      expect(r.listo).toBe(true);
      expect(r.movimientos).toBe(1);
    });
  });

  describe('previsualizar: errores que bloquean el renglón', () => {
    it('movimiento repetido en el archivo (misma CURP, tipo y fecha)', async () => {
      servidorModel.findAll.mockResolvedValue([existente()]);

      const resultado = await service.previsualizar(
        csv(renglon(), renglon({ rfc: 'OTRA010101' })),
      );

      expect(resultado.filas.map((f) => f.errores)).toEqual([
        [],
        ['Movimiento repetido: ya está en «servidores.csv» renglón 2'],
      ]);
      expect(resultado.conErrores).toBe(1);
    });

    it('falta la CURP, el tipo o la fecha del movimiento', async () => {
      const resultado = await service.previsualizar(
        csv(
          renglon({ curp: '' }),
          renglon({ curp: 'LOXA020202MMCPXN09', tipo_movimiento: '' }),
          renglon({ curp: 'LOXA030303MMCPXN09', fecha_movimiento: '' }),
          renglon({
            curp: 'LOXA040404MMCPXN09',
            tipo_movimiento: '5',
          }),
          renglon({
            curp: 'LOXA050505MMCPXN09',
            fecha_movimiento: '31/02/2025',
          }),
        ),
      );

      expect(resultado.filas.map((f) => f.errores)).toEqual([
        ['Falta el dato «curp»'],
        ['Falta el dato «tipo_movimiento»'],
        ['Falta el dato «fecha_movimiento»'],
        ['El tipo de movimiento «Intereses» no se puede cargar por archivo'],
        ['La fecha del movimiento no es válida (usa dd/mm/aaaa)'],
      ]);
      expect(servidoresService.validarAlta).not.toHaveBeenCalled();
    });

    it('acepta el tipo de movimiento por nombre, sin importar acentos ni mayúsculas', async () => {
      const nombres: [string, number][] = [
        ['INICIAL (INGRESO)', 1],
        ['ingreso', 1],
        ['Reingreso', 2],
        ['MODIFICACIÓN', 3],
        ['Modificacion', 3],
        ['CONCLUSIÓN', 4],
        ['baja', 4],
      ];
      const r = await service.previsualizar(
        csv(
          ...nombres.map(([t], i) =>
            renglon({
              curp: `LOXA0${i}0101MMCPXN09`,
              rfc: `ZZZZ01010${i}`,
              tipo_movimiento: t.includes(',') ? `"${t}"` : t,
            }),
          ),
        ),
      );
      expect(r.filas.flatMap((f) => f.errores)).toEqual([]);
      const llamadas = servidoresService.validarAlta.mock.calls as unknown as [
        { tipoMovimientoId: number },
      ][];
      const ids = llamadas.map(([dto]) => dto.tipoMovimientoId);
      expect(ids).toEqual(nombres.map(([, id]) => id));
    });

    it('un nombre de tipo de movimiento desconocido da un error claro', async () => {
      const { filas } = await service.previsualizar(
        csv(renglon({ tipo_movimiento: 'Vacaciones' })),
      );
      expect(filas[0].errores[0]).toContain('«Vacaciones» no es válido');
    });

    it('recorta los espacios del nivel del cargo en los datos del movimiento', async () => {
      servidorModel.findAll.mockResolvedValue([
        existente({ nivelCargo: ' 14-3 ' }),
      ]);
      const { filas } = await service.previsualizar(
        csv(renglon({ nivel_cargo: '' })),
      );
      expect(filas[0].datos?.nivelCargo).toBe('14-3');
    });

    it('un tipo de movimiento que no existe en la base es error también en movimientos', async () => {
      servidorModel.findAll.mockResolvedValue([existente()]);
      servidoresService.validarTipoMovimiento.mockRejectedValue(
        new BadRequestException('El tipo de movimiento no es válido'),
      );

      const { filas } = await service.previsualizar(
        csv(renglon({ tipo_movimiento: '9' })),
      );

      expect(filas[0].errores).toEqual(['El tipo de movimiento no es válido']);
    });
  });

  describe('confirmar', () => {
    const dosValidas = () =>
      csv(
        renglon(),
        renglon({
          curp: 'LOXA020202MMCPXN09',
          rfc: 'ZZZZ010101',
        }),
        renglon({ curp: 'MALO' }),
      );

    it('da de alta al servidor nuevo con su primera declaración (obligado por omisión)', async () => {
      servidorModel.create
        .mockResolvedValueOnce({ id: 10 })
        .mockResolvedValueOnce({ id: 11 });
      declaracionModel.create.mockResolvedValue({ id: 1 });

      const resultado = await service.confirmar(dosValidas(), 1);

      expect(resultado).toMatchObject({
        insertados: 2,
        nuevos: 2,
        actualizados: 0,
        omitidos: 1,
        fallidos: [],
      });
      expect(servidorModel.create).toHaveBeenCalledWith(
        expect.objectContaining({ fechaInicio: '2025-01-01' }),
        { transaction },
      );
      expect(declaracionModel.create).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          servidorPublicoId: 11,
          tipoMovimientoId: 1,
          fechaDeclaracion: '2025-01-15',
          estatusDeclaracionId: 1,
          honorarios: 2,
          cargo: 'ANALISTA',
          nivelCargo: '25-1',
          obligado: true,
          motivoNoObligadoId: null,
        }),
      );
      expect(sequelize.transaction).toHaveBeenCalledTimes(2);
      expect(transaction.commit).toHaveBeenCalledTimes(2);
      expect(transaction.rollback).not.toHaveBeenCalled();
      expect(copiarArbolDeclaracion).not.toHaveBeenCalled();
    });

    it('con renglones seleccionados solo procesa esos', async () => {
      servidorModel.create.mockResolvedValue({ id: 10 });
      declaracionModel.create.mockResolvedValue({ id: 1 });

      const resultado = await service.confirmar(dosValidas(), 1, {
        renglones: [3],
      });

      expect(resultado).toMatchObject({
        insertados: 1,
        nuevos: 1,
        omitidos: 2,
      });
      expect(servidorModel.create).toHaveBeenCalledTimes(1);
      expect(servidorModel.create).toHaveBeenCalledWith(
        expect.objectContaining({ curp: 'LOXA020202MMCPXN09' }),
        { transaction },
      );
    });

    it('si ningún renglón seleccionado es válido, rechaza', async () => {
      await expect(
        service.confirmar(dosValidas(), 1, { renglones: [4, 99] }),
      ).rejects.toThrow('Ninguno de los renglones seleccionados');
      expect(servidorModel.create).not.toHaveBeenCalled();
    });

    it('obligado=1 marca no obligado con motivo 3; cualquier otro valor, obligado', async () => {
      servidorModel.create.mockResolvedValue({ id: 10 });
      declaracionModel.create.mockResolvedValue({ id: 1 });

      await service.confirmar(
        csv(
          renglon({ obligado: '1' }),
          renglon({
            curp: 'LOXA020202MMCPXN09',
            rfc: 'ZZZZ010101',
            obligado: '0',
          }),
        ),
        1,
      );

      expect(declaracionModel.create).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ obligado: false, motivoNoObligadoId: 3 }),
      );
      expect(declaracionModel.create).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ obligado: true, motivoNoObligadoId: null }),
      );
    });

    it('si el servidor existe: actualiza cargo/adscripción, crea declaración y copia la anterior', async () => {
      const servidor = existente();
      servidorModel.findAll.mockResolvedValue([servidor]);
      declaracionModel.findOne.mockResolvedValue({
        id: 77,
        correoInstitucional: 'a@b.mx',
        honorarios: 1,
        paisId: 4,
      });
      declaracionModel.create.mockResolvedValue({ id: 99 });

      const resultado = await service.confirmar(
        csv(renglon({ obligado: '1', cve_issemym: '1234567' })),
        1,
      );

      expect(resultado).toMatchObject({
        insertados: 1,
        nuevos: 0,
        actualizados: 1,
        omitidos: 0,
        fallidos: [],
      });
      expect(servidorModel.create).not.toHaveBeenCalled();
      expect(servidor.update).toHaveBeenCalledWith(
        {
          nivelCargo: '25-1',
          cargo: 'ANALISTA',
          cveIssemym: '1234567',
          honorarios: 2,
          tipoDependenciaId: 3,
          tipoDireccionId: 7,
          // La columna departamento_id viene vacía: conserva el actual.
          tipoDepartamentoId: 9,
        },
        { transaction },
      );
      expect(declaracionModel.findOne).toHaveBeenCalledWith({
        where: {
          servidorPublicoId: 10,
          tipoMovimientoId: { [Op.ne]: 5 },
        },
        order: [['id', 'DESC']],
      });
      expect(declaracionModel.create).toHaveBeenCalledWith(
        expect.objectContaining({
          servidorPublicoId: 10,
          tipoMovimientoId: 1,
          fechaDeclaracion: '2025-01-15',
          estatusDeclaracionId: 1,
          obligado: false,
          motivoNoObligadoId: 3,
          cargo: 'ANALISTA',
          nivelCargo: '25-1',
          correoInstitucional: 'a@b.mx',
          // El archivo dice NO: manda sobre el 1 de la declaración anterior.
          honorarios: 2,
          paisId: 4,
        }),
      );
      expect(copiarArbolDeclaracion).toHaveBeenCalledWith(
        conexionDeclaranet,
        77,
        99,
        expect.any(Map),
      );
      expect(transaction.commit).toHaveBeenCalled();
    });

    it('un movimiento con departamento desconocido conserva la adscripción y el cargo actuales', async () => {
      const servidor = existente();
      servidorModel.findAll.mockResolvedValue([servidor]);
      declaracionModel.findOne.mockResolvedValue(null);
      declaracionModel.create.mockResolvedValue({ id: 99 });

      const resultado = await service.confirmar(
        csvCon(COLUMNAS_MOVIMIENTO, {
          dependencia: 'Legislatura',
          direccion: 'Dirección de Finanzas',
          departamento: 'Oficina que no existe',
        }),
        1,
      );

      expect(resultado).toMatchObject({
        actualizados: 1,
        conAvisos: 1,
        fallidos: [],
      });
      expect(servidor.update).toHaveBeenCalledWith(
        {
          tipoDependenciaId: 3,
          tipoDireccionId: 7,
          tipoDepartamentoId: 9,
        },
        { transaction },
      );
      expect(declaracionModel.create).toHaveBeenCalledWith(
        expect.objectContaining({ cargo: 'JEFA', nivelCargo: '20-1' }),
      );
    });

    it('un movimiento sin honorarios en el archivo hereda el de la declaración anterior', async () => {
      const servidor = existente();
      servidorModel.findAll.mockResolvedValue([servidor]);
      declaracionModel.findOne.mockResolvedValue({ id: 77, honorarios: 1 });
      declaracionModel.create.mockResolvedValue({ id: 99 });

      await service.confirmar(csv(renglon({ honorarios: '' })), 1);

      const [cambios] = servidor.update.mock.calls[0] as [object];
      expect(cambios).not.toHaveProperty('honorarios');
      expect(declaracionModel.create).toHaveBeenCalledWith(
        expect.objectContaining({ honorarios: 1 }),
      );
    });

    it('un movimiento sin honorarios en archivo ni en la declaración anterior usa el de la ficha', async () => {
      servidorModel.findAll.mockResolvedValue([existente()]);
      declaracionModel.findOne.mockResolvedValue({ id: 77, honorarios: null });
      declaracionModel.create.mockResolvedValue({ id: 99 });

      await service.confirmar(csv(renglon({ honorarios: '' })), 1);

      expect(declaracionModel.create).toHaveBeenCalledWith(
        expect.objectContaining({ honorarios: 2 }),
      );
    });

    it('un movimiento con honorarios inválido avisa y conserva el actual', async () => {
      const servidor = existente();
      servidorModel.findAll.mockResolvedValue([servidor]);
      declaracionModel.findOne.mockResolvedValue(null);
      declaracionModel.create.mockResolvedValue({ id: 99 });

      const resultado = await service.confirmar(
        csv(renglon({ honorarios: 'tal' })),
        1,
      );

      expect(resultado).toMatchObject({ actualizados: 1, fallidos: [] });
      const [cambios] = servidor.update.mock.calls[0] as [object];
      expect(cambios).not.toHaveProperty('honorarios');
      expect(declaracionModel.create).toHaveBeenCalledWith(
        expect.objectContaining({ honorarios: 2 }),
      );
    });

    it('si el servidor existe y no tiene declaración previa, no copia nada', async () => {
      servidorModel.findAll.mockResolvedValue([existente()]);
      declaracionModel.findOne.mockResolvedValue(null);
      declaracionModel.create.mockResolvedValue({ id: 99 });

      await service.confirmar(csv(renglon()), 1);

      expect(declaracionModel.create).toHaveBeenCalledWith(
        expect.objectContaining({ honorarios: 2, obligado: true }),
      );
      expect(copiarArbolDeclaracion).not.toHaveBeenCalled();
    });

    it('responde 400 si no hay renglones válidos', async () => {
      await expect(
        service.confirmar(csv(renglon({ curp: 'MALO' })), 1),
      ).rejects.toThrow('No hay renglones válidos para cargar');
      expect(sequelize.transaction).not.toHaveBeenCalled();
    });

    it('un renglón que falla se revierte y compensa sin detener los demás', async () => {
      servidorModel.create
        .mockResolvedValueOnce({ id: 10 })
        .mockResolvedValueOnce({ id: 11 });
      const huerfana = {
        id: 5,
        destroy: jest.fn().mockResolvedValue(undefined),
      };
      declaracionModel.create
        .mockResolvedValueOnce(huerfana)
        .mockRejectedValueOnce(new Error('declaranet caído'))
        .mockResolvedValueOnce({ id: 6 });

      const resultado = await service.confirmar(
        csv(
          renglon(),
          renglon({ curp: 'LOXA020202MMCPXN09', rfc: 'ZZZZ010101' }),
        ),
        1,
      );

      expect(resultado.insertados).toBe(1);
      expect(resultado.fallidos).toEqual([
        { renglon: 3, mensaje: 'Error inesperado al guardar el renglón' },
      ]);
      expect(transaction.rollback).toHaveBeenCalledTimes(1);
      expect(deshacerCopia).toHaveBeenCalledTimes(1);
      expect(transaction.commit).toHaveBeenCalledTimes(1);
    });

    it('si falla el commit borra la declaración creada', async () => {
      servidorModel.create.mockResolvedValue({ id: 10 });
      const declaracion = {
        id: 5,
        destroy: jest.fn().mockResolvedValue(undefined),
      };
      declaracionModel.create.mockResolvedValue(declaracion);
      transaction.commit.mockRejectedValue(new Error('commit falló'));

      const resultado = await service.confirmar(csv(renglon()), 1);

      expect(resultado.fallidos).toHaveLength(1);
      expect(transaction.rollback).toHaveBeenCalled();
      expect(declaracion.destroy).toHaveBeenCalledWith({ force: true });
    });

    it('si falla la copia del árbol revierte, deshace lo copiado y reporta el renglón', async () => {
      servidorModel.findAll.mockResolvedValue([existente()]);
      declaracionModel.findOne.mockResolvedValue({ id: 77 });
      const nueva = { id: 99, destroy: jest.fn().mockResolvedValue(undefined) };
      declaracionModel.create.mockResolvedValue(nueva);
      jest
        .mocked(copiarArbolDeclaracion)
        .mockRejectedValue(new Error('falla copia'));

      const resultado = await service.confirmar(csv(renglon()), 1);

      expect(resultado).toMatchObject({ insertados: 0, omitidos: 1 });
      expect(resultado.fallidos).toHaveLength(1);
      expect(transaction.rollback).toHaveBeenCalled();
      expect(transaction.commit).not.toHaveBeenCalled();
      expect(deshacerCopia).toHaveBeenCalledWith(
        conexionDeclaranet,
        expect.any(Map),
      );
      expect(nueva.destroy).toHaveBeenCalledWith({ force: true });
    });

    it('si al confirmar el RFC de un alta ya es de otra persona, solo falla ese renglón', async () => {
      // Previsualización: sin coincidencias; al confirmar aparece otro servidor con ese RFC.
      servidorModel.findAll
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([existente({ curp: 'LOXA020202MMCPXN09' })]);

      const resultado = await service.confirmar(csv(renglon()), 1);

      expect(resultado.insertados).toBe(0);
      expect(resultado.fallidos[0]).toEqual({
        renglon: 2,
        mensaje:
          'La CURP no está en el padrón, pero el RFC y la homoclave ya pertenecen a otro servidor público (ANA LOPEZ, CURP LOXA020202MMCPXN09); revisa la CURP del archivo',
      });
      expect(transaction.rollback).toHaveBeenCalled();
      expect(declaracionModel.create).not.toHaveBeenCalled();
    });

    it('si al confirmar la CURP de un alta ya existe, se registra como movimiento', async () => {
      servidorModel.findAll
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([existente()]);
      declaracionModel.findOne.mockResolvedValue(null);
      declaracionModel.create.mockResolvedValue({ id: 1 });

      const resultado = await service.confirmar(csv(renglon()), 1);

      expect(resultado).toMatchObject({
        actualizados: 1,
        nuevos: 0,
        fallidos: [],
      });
      expect(servidorModel.create).not.toHaveBeenCalled();
    });
  });

  describe('datos de renglones con errores', () => {
    it('devuelve lo que se pudo leer aunque el renglón no pase', async () => {
      const r = await service.previsualizar(
        csv(
          renglon({
            curp: '',
            dependencia_id: '3',
            direccion_id: '7',
            tipo_movimiento: '4',
          }),
          renglon({
            nivel_cargo: 'xx',
            dependencia_id: '99',
            tipo_movimiento: 'otro',
          }),
        ),
      );
      expect(r.filas[0].errores.length).toBeGreaterThan(0);
      expect(r.filas[0].datos).toMatchObject({
        dependencia: 'LEGISLATURA',
        direccion: 'DIRECCION DE FINANZAS',
        tipoMovimiento: 'Conclusión',
        fechaMovimiento: '2025-01-15',
        cargo: 'ANALISTA',
      });
      // Tipo de movimiento ilegible: ese campo queda null; el resto se conserva.
      expect(r.filas[1].datos).toMatchObject({
        tipoMovimiento: null,
        fechaMovimiento: '2025-01-15',
      });
    });

    it('una fila con otros errores además de «ya registrado» no es «ya registrado»', async () => {
      servidorModel.findAll.mockResolvedValue([existente()]);
      declaracionModel.findAll.mockResolvedValue([
        {
          servidorPublicoId: 10,
          tipoMovimientoId: 1,
          fechaDeclaracion: '2025-01-15',
        },
      ]);
      const r = await service.previsualizar(csv(renglon(), renglon()));
      // La segunda es repetida dentro del archivo (error propio) y además ya existe.
      expect(r.filas[0].yaRegistrado).toBe(true);
      expect(r.filas[1].yaRegistrado).toBe(false);
      expect(r.conErrores).toBe(1);
      expect(r.yaRegistradas).toBe(1);
    });
  });

  describe('movimiento ya registrado', () => {
    it('no pasa si el servidor ya tiene una declaración con ese tipo y fecha', async () => {
      servidorModel.findAll.mockResolvedValue([existente()]);
      declaracionModel.findAll.mockResolvedValue([
        {
          servidorPublicoId: 10,
          tipoMovimientoId: 1,
          fechaDeclaracion: '2025-01-15',
        },
      ]);
      const r = await service.previsualizar(
        csv(
          renglon(),
          renglon({ tipo_movimiento: '4', fecha_movimiento: '15/09/2026' }),
        ),
      );
      expect(r.filas[0].errores).toEqual([
        'Este movimiento ya está registrado (Ingreso, 15/01/2025)',
      ]);
      expect(r.filas[1].errores).toEqual([]);
      expect(r.filas[0].yaRegistrado).toBe(true);
      expect(r.filas[1].yaRegistrado).toBe(false);
      // No cuenta como error: tiene su propio estado.
      expect(r).toMatchObject({ yaRegistradas: 1, conErrores: 0, validas: 1 });
      // Una sola consulta en lote para todas las filas.
      expect(declaracionModel.findAll).toHaveBeenCalledTimes(1);
    });

    it('al confirmar falla solo esa fila si el movimiento ya existe', async () => {
      servidorModel.findAll.mockResolvedValue([existente()]);
      declaracionModel.findOne.mockResolvedValue(null);
      declaracionModel.count.mockResolvedValue(1);
      declaracionModel.create.mockResolvedValue({ id: 1 });
      const r = await service.confirmar(csv(renglon()), 1);
      expect(r.insertados).toBe(0);
      expect(r.fallidos[0].mensaje).toBe(
        'Este movimiento ya está registrado (Ingreso, 15/01/2025)',
      );
      expect(declaracionModel.create).not.toHaveBeenCalled();
    });
  });

  describe('varios archivos', () => {
    const archivoNombrado = (nombre: string, ...renglones: string[]) => ({
      ...csv(...renglones),
      originalname: nombre,
    });

    it('la misma CURP con distinta fecha o tipo pasa en ambos archivos, con aviso', async () => {
      const r = await service.previsualizarVarios([
        { archivo: archivoNombrado('q16.csv', renglon()) },
        {
          archivo: archivoNombrado(
            'q18.csv',
            renglon({ tipo_movimiento: '4', fecha_movimiento: '15/09/2026' }),
          ),
        },
      ]);

      const [a, b] = r.archivos;
      expect(a.filas[0].errores).toEqual([]);
      expect(b.filas[0].errores).toEqual([]);
      expect(a.filas[0].accion).toBe('alta');
      expect(b.filas[0].accion).toBe('movimiento');
      expect(b.filas[0].avisos).toContain(
        'Se registra después del alta de «q16.csv» renglón 2',
      );
      expect(a.filas[0].avisos[0]).toBe(
        'Esta persona también tiene un movimiento en «q18.csv» renglón 2 (Conclusión, 15/09/2026); se registran en orden de fecha',
      );
      expect(r).toMatchObject({
        validas: 2,
        conErrores: 0,
        altas: 1,
        movimientos: 1,
      });
    });

    it('el movimiento repetido entre archivos (CURP, tipo y fecha) no pasa', async () => {
      const r = await service.previsualizarVarios([
        { archivo: archivoNombrado('a.csv', renglon()) },
        { archivo: archivoNombrado('b.csv', renglon()) },
      ]);
      expect(r.archivos[1].filas[0].errores).toEqual([
        'Movimiento repetido: ya está en «a.csv» renglón 2',
      ]);
      expect(r.archivos[0].filas[0].errores).toEqual([]);
    });

    it('el alta es la fila más antigua aunque venga en el archivo posterior', async () => {
      const r = await service.previsualizarVarios([
        {
          archivo: archivoNombrado(
            'tarde.csv',
            renglon({ tipo_movimiento: '3', fecha_movimiento: '01/03/2025' }),
          ),
        },
        { archivo: archivoNombrado('temprano.csv', renglon()) },
      ]);
      expect(r.archivos[1].filas[0].accion).toBe('alta');
      expect(r.archivos[0].filas[0].accion).toBe('movimiento');
    });

    it('si la primera alta no pasa, las siguientes de esa CURP tampoco', async () => {
      const r = await service.previsualizarVarios([
        { archivo: archivoNombrado('a.csv', renglon({ nombre: '' })) },
        {
          archivo: archivoNombrado(
            'b.csv',
            renglon({ tipo_movimiento: '4', fecha_movimiento: '15/09/2026' }),
          ),
        },
      ]);
      expect(r.archivos[0].filas[0].errores).toContain(
        'Falta el dato «nombre»',
      );
      expect(r.archivos[1].filas[0].errores).toEqual([
        'La alta de esta persona («a.csv» renglón 2) no pasa; corrígela para registrar este movimiento',
      ]);
    });

    it('un archivo ilegible se reporta sin detener a los demás', async () => {
      const r = await service.previsualizarVarios([
        { archivo: { ...archivoCsv(''), originalname: 'vacio.csv' } },
        { archivo: archivoNombrado('b.csv', renglon()) },
      ]);
      expect(r.archivos[0].error).toEqual(expect.any(String));
      expect(r.archivos[0].listo).toBe(false);
      expect(r.archivos[1].listo).toBe(true);
    });

    it('al confirmar registra en orden cronológico entre archivos: alta y luego movimiento', async () => {
      servidorModel.findAll
        .mockResolvedValueOnce([]) // análisis
        .mockResolvedValueOnce([]) // alta
        .mockResolvedValueOnce([existente()]); // movimiento
      servidorModel.create.mockResolvedValue({ id: 10 });
      declaracionModel.findOne.mockResolvedValue(null);
      declaracionModel.create.mockResolvedValue({ id: 1 });

      const r = await service.confirmarVarios(
        [
          {
            // Archivo 0: el movimiento más reciente.
            archivo: archivoNombrado(
              'q18.csv',
              renglon({ tipo_movimiento: '4', fecha_movimiento: '15/09/2026' }),
            ),
          },
          {
            archivo: archivoNombrado(
              'q16.csv',
              renglon({ fecha_movimiento: '16/08/2026' }),
            ),
          },
        ],
        [
          { archivo: 0, renglones: [2] },
          { archivo: 1, renglones: [2] },
        ],
        1,
      );

      expect(r).toMatchObject({
        insertados: 2,
        nuevos: 1,
        actualizados: 1,
        fallidos: [],
      });
      expect(
        declaracionModel.create.mock.calls.map(
          (c: [{ fechaDeclaracion: string }]) => c[0].fechaDeclaracion,
        ),
      ).toEqual(['2026-08-16', '2026-09-15']);
      expect(servidorModel.create).toHaveBeenCalledTimes(1);
    });

    it('solo registra los renglones elegidos de cada archivo', async () => {
      servidorModel.findAll.mockResolvedValue([existente()]);
      declaracionModel.findOne.mockResolvedValue(null);
      declaracionModel.create.mockResolvedValue({ id: 1 });
      const r = await service.confirmarVarios(
        [
          { archivo: archivoNombrado('a.csv', renglon()) },
          {
            archivo: archivoNombrado(
              'b.csv',
              renglon({ tipo_movimiento: '3', fecha_movimiento: '01/03/2025' }),
            ),
          },
        ],
        [{ archivo: 1, renglones: [2] }],
        1,
      );
      expect(r.insertados).toBe(1);
      expect(declaracionModel.create).toHaveBeenCalledTimes(1);
      expect(
        (
          declaracionModel.create.mock.calls[0] as [
            { fechaDeclaracion: string },
          ]
        )[0].fechaDeclaracion,
      ).toBe('2025-03-01');
    });
  });

  describe('archivo de Excel con los títulos del sistema de nómina', () => {
    const TITULOS = [
      'FECHA DE MOVIMIENTO',
      'FECHA DE INICIO',
      'R.F.C.',
      'HOMCVE',
      'C.U.R.P',
      'NOMBRE',
      'PRIMER APELLIDO',
      'SEGUNDO APELLIDO',
      'CARGO',
      'NIVEL DEL EMPLEO',
      'CVE. DEPENDENCIA',
      'DEPENDENCIA',
      'CVE. DIRECCIÓN',
      'DIRECCIÓN',
      'CVE. DEPARTAMENTO',
      'DEPARTAMENTO',
      'ESTA CONTRATADO POR HONORARIOS',
      'CVE. ISSEMYM',
      'TIPO MOV',
      'DTO',
    ];
    const DATOS = (sobre: Record<number, unknown> = {}) => {
      const fila: unknown[] = [
        46249,
        45763,
        'LOPA010101',
        ' AB1',
        'LOXA010101MMCPXN09',
        'ANA',
        'LOPEZ',
        '',
        'ANALISTA D',
        ' 21-1 ',
        2,
        'SECRETARÍA DE ASUNTOS PARLAMENTARIOS',
        20001,
        'DIR DE RECURSOS MATERIALES',
        20051,
        'COORD DE SECRETARIOS TECNICOS',
        'NO',
        901941,
        4,
        42,
      ];
      for (const [i, v] of Object.entries(sobre)) fila[Number(i)] = v;
      return fila;
    };
    const excel = (filas: unknown[][], titulos: string[] = TITULOS) => {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.aoa_to_sheet([titulos, ...filas]),
        'Hoja1',
      );
      return {
        buffer: Buffer.from(
          XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }),
        ),
        originalname: 'Archivo Q16.xlsx',
        mimetype: 'application/octet-stream',
        size: 1,
      };
    };
    const catalogos = () => {
      dependenciaModel.findAll.mockResolvedValue([
        { id: 1, nombre: 'Secretaría de Asuntos Parlamentarios' },
        { id: 8, nombre: 'Legislatura' },
      ]);
      direccionModel.findAll.mockResolvedValue([
        {
          id: 11,
          nombre: 'DIRECCION DE RECURSOS MATERIALES',
          dependenciaId: 1,
        },
      ]);
      departamentoModel.findAll.mockResolvedValue([
        {
          id: 200,
          nombre: 'COORDINACION DE SECRETARIOS TECNICOS',
          dependenciaId: 1,
          direccionId: 11,
        },
      ]);
    };

    it('lee fechas seriales, recorta espacios y resuelve la adscripción por nombre', async () => {
      catalogos();
      const r = await service.previsualizar(excel([DATOS()]));

      expect(r).toMatchObject({
        formato: 'xlsx',
        listo: true,
        total: 1,
        validas: 1,
        conErrores: 0,
        conAvisos: 0,
        altas: 1,
      });
      const dto = servidoresService.validarAlta.mock.calls[0] as unknown[];
      expect(dto[0]).toMatchObject({
        fechaDeclaracion: '2026-08-15',
        fechaInicio: '2025-04-16',
        homoclave: 'AB1',
        nivelCargo: '21-1',
        cveIssemym: '901941',
        tipoDependenciaId: 1,
        tipoDireccionId: 11,
        tipoDepartamentoId: 200,
        honorarios: 2,
        tipoMovimientoId: 4,
      });
    });

    it('acepta claves ISSEMYM de 1 a 7 dígitos tal cual y rechaza otras en altas', async () => {
      catalogos();
      const r = await service.previsualizar(
        excel([
          DATOS({ 17: 12345 }),
          DATOS({ 17: 'AB12', 2: 'XXXX010101', 4: 'LOXA020202MMCPXN09' }),
        ]),
      );
      expect(r.filas[0].errores).toEqual([]);
      expect(
        (servidoresService.validarAlta.mock.calls[0] as unknown[])[0],
      ).toMatchObject({
        cveIssemym: '12345',
      });
      expect(r.filas[1].errores).toEqual([
        'La clave ISSEMYM debe tener hasta 7 dígitos',
      ]);
    });

    it('una dirección parecida se toma sola con aviso y no bloquea el renglón', async () => {
      catalogos();
      const r = await service.previsualizar(
        excel([DATOS({ 13: 'DIR RECURSOS MATERIAL' })]),
      );
      expect(r.validas).toBe(1);
      expect(r.filas[0].errores).toEqual([]);
      expect(r.filas[0].avisos).toEqual([
        'Dirección aproximada: «DIR RECURSOS MATERIAL» → «DIRECCION DE RECURSOS MATERIALES»',
      ]);
      expect(r.conAvisos).toBe(1);
      expect(r.filas[0].datos?.direccion).toBe(
        'DIRECCION DE RECURSOS MATERIALES',
      );
    });

    it('si falta una columna obligatoria avisa y permite elegir la columna a mano', async () => {
      catalogos();
      const titulos = TITULOS.map((t) =>
        t === 'TIPO MOV' ? 'TIPO DE MOVIMIENTOS' : t,
      );
      const archivo = excel([DATOS()], titulos);
      const r = await service.previsualizar(archivo);
      expect(r.listo).toBe(false);
      expect(r.faltantes).toEqual(['tipo_movimiento']);
      expect(r.filas).toEqual([]);
      expect(r.total).toBe(0);
      const campo = r.campos.find((c) => c.clave === 'tipo_movimiento')!;
      expect(campo.indice).toBeNull();
      expect(campo.sugerencia).toBe(18);
      await expect(service.confirmar(archivo, 1)).rejects.toThrow(
        'Tipo de movimiento',
      );

      const manual = await service.previsualizar(archivo, {
        mapeo: { tipo_movimiento: 18 },
      });
      expect(manual.listo).toBe(true);
      expect(manual.validas).toBe(1);
    });

    it('rechaza una columna elegida que no existe', async () => {
      await expect(
        service.previsualizar(excel([DATOS()]), { mapeo: { nombre: 99 } }),
      ).rejects.toThrow('no existe');
    });

    it('los errores usan los títulos del archivo', async () => {
      catalogos();
      const r = await service.previsualizar(
        excel([DATOS({ 5: '', 4: 'MALA' })]),
      );
      expect(r.filas[0].errores).toEqual(
        expect.arrayContaining(['Falta el dato «NOMBRE»']),
      );
    });
  });
});
