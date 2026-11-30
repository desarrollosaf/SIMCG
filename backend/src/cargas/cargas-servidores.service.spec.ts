import { BadRequestException } from '@nestjs/common';
import { getConnectionToken, getModelToken } from '@nestjs/sequelize';
import { Test } from '@nestjs/testing';
import { Op } from 'sequelize';
import * as XLSX from 'xlsx-js-style';
import { Declaracion } from '../database/models/declaracion.model';
import { EquivalenciaAdscripcion } from '../database/models/equivalencia-adscripcion.model';
import { ServidorPublico } from '../database/models/servidor-publico.model';
import { TipoDepartamento } from '../database/models/tipo-departamento.model';
import { TipoDependencia } from '../database/models/tipo-dependencia.model';
import { TipoDireccion } from '../database/models/tipo-direccion.model';
import { ServidoresService } from '../servidores/servidores.service';
import { CargasServidoresService } from './cargas-servidores.service';
import { copiarArbolDeclaracion, deshacerCopia } from './copiar-declaracion';

jest.mock('./copiar-declaracion');

const ENCABEZADO =
  'nombre,primer_apellido,segundo_apellido,curp,rfc,homoclave,fecha_inicio,cargo,nivel_cargo,cve_issemym,dependencia_id,direccion_id,departamento_id,honorarios,tipo_movimiento,fecha_movimiento,obligado';

const renglon = (sobre: Record<string, string> = {}) => {
  const base: Record<string, string> = {
    nombre: 'ana',
    primer_apellido: 'lopez',
    segundo_apellido: '',
    curp: 'LOPA010101MMCPNA09',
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
    ...sobre,
  };
  return ENCABEZADO.split(',')
    .map((c) => base[c])
    .join(',');
};

const csv = (...renglones: string[]) => ({
  buffer: Buffer.from([ENCABEZADO, ...renglones].join('\n')),
  originalname: 'servidores.csv',
  mimetype: 'text/csv',
  size: 1,
});

describe('CargasServidoresService', () => {
  let service: CargasServidoresService;

  const transaction = { commit: jest.fn(), rollback: jest.fn() };
  const sequelize = { transaction: jest.fn() };
  const conexionDeclaranet = { query: jest.fn() };
  const servidorModel = { create: jest.fn(), findAll: jest.fn() };
  const declaracionModel = {
    create: jest.fn(),
    findOne: jest.fn(),
    sequelize: conexionDeclaranet,
  };
  const servidoresService = {
    validarAlta: jest.fn(),
    atributos: jest.fn((dto: object, extra: object) => ({ ...dto, ...extra })),
  };

  // Con el layout de ids no se consulta el catálogo; por si acaso, vacío.
  const modeloCatalogo = () => ({
    findAll: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
  });
  const dependenciaModel = modeloCatalogo();
  const direccionModel = modeloCatalogo();
  const departamentoModel = modeloCatalogo();
  const equivalenciaModel = modeloCatalogo();

  const existente = (sobre: Record<string, unknown> = {}) => ({
    id: 10,
    curp: 'LOPA010101MMCPNA09',
    rfc: 'LOPA010101',
    honorarios: 2,
    update: jest.fn().mockResolvedValue(undefined),
    ...sobre,
  });

  beforeEach(async () => {
    jest.resetAllMocks();
    sequelize.transaction.mockResolvedValue(transaction);
    transaction.rollback.mockResolvedValue(undefined);
    servidorModel.findAll.mockResolvedValue([]);
    for (const m of [
      dependenciaModel,
      direccionModel,
      departamentoModel,
      equivalenciaModel,
    ]) {
      m.findAll.mockResolvedValue([]);
      m.findOne.mockResolvedValue(null);
    }
    servidoresService.atributos.mockImplementation(
      (dto: object, extra: object) => ({ ...dto, ...extra }),
    );
    jest.mocked(copiarArbolDeclaracion).mockResolvedValue(undefined);
    jest.mocked(deshacerCopia).mockResolvedValue(undefined);

    const modulo = await Test.createTestingModule({
      providers: [
        CargasServidoresService,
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
        {
          provide: getModelToken(EquivalenciaAdscripcion),
          useValue: equivalenciaModel,
        },
      ],
    }).compile();
    service = modulo.get(CargasServidoresService);
  });

  describe('previsualizar', () => {
    it('marca como alta un renglón correcto de un servidor nuevo y normaliza los datos', async () => {
      const resultado = await service.previsualizar(csv(renglon()));

      expect(resultado).toMatchObject({
        listo: true,
        total: 1,
        validas: 1,
        conErrores: 0,
        filas: [
          {
            renglon: 2,
            curp: 'LOPA010101MMCPNA09',
            nombre: 'ANA LOPEZ',
            errores: [],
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
            [Op.or]: [{ curp: 'LOPA010101MMCPNA09' }, { rfc: 'LOPA010101' }],
          },
        }),
      );
    });

    it('un servidor que ya existe con la misma CURP y RFC no es error: es un movimiento', async () => {
      servidorModel.findAll.mockResolvedValue([existente()]);

      const resultado = await service.previsualizar(csv(renglon()));

      expect(resultado.conErrores).toBe(0);
      expect(resultado.filas[0]).toMatchObject({
        errores: [],
        accion: 'movimiento',
      });
    });

    it('reporta error si la CURP existe con otro RFC', async () => {
      servidorModel.findAll.mockResolvedValue([
        existente({ rfc: 'OTRA010101' }),
      ]);

      const { filas } = await service.previsualizar(csv(renglon()));

      expect(filas[0].accion).toBeNull();
      expect(filas[0].errores).toEqual([
        'La CURP ya existe con otro RFC (OTRA010101); no coincide con el RFC LOPA010101',
      ]);
    });

    it('reporta error si el RFC existe con otra CURP', async () => {
      servidorModel.findAll.mockResolvedValue([
        existente({ curp: 'ZZZZ010101MMCPNA09' }),
      ]);

      const { filas } = await service.previsualizar(csv(renglon()));

      expect(filas[0].errores).toEqual([
        'El RFC ya existe con otra CURP (ZZZZ010101MMCPNA09); no coincide con la CURP LOPA010101MMCPNA09',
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
          renglon({ nombre: '', rfc: '' }),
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
        'Falta el dato "nombre"',
        'Falta el dato "rfc"',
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

    it('la columna obligado es opcional', async () => {
      const sinColumna = {
        buffer: Buffer.from(
          [
            ENCABEZADO.replace(',obligado', ''),
            renglon().replace(/,$/, ''),
          ].join('\n'),
        ),
        originalname: 'servidores.csv',
        mimetype: 'text/csv',
        size: 1,
      };
      const resultado = await service.previsualizar(sinColumna);
      expect(resultado.conErrores).toBe(0);
    });

    it('detecta repetidos dentro del archivo por CURP y por RFC+homoclave', async () => {
      const resultado = await service.previsualizar(
        csv(
          renglon(),
          renglon({ rfc: 'OTRA010101', homoclave: 'ZZ9' }),
          renglon({ curp: 'ZZZZ010101MMCPNA09' }),
        ),
      );

      expect(resultado.filas.map((f) => f.errores)).toEqual([
        [],
        ['Repetido en el renglón 2'],
        ['Repetido en el renglón 2'],
      ]);
    });

    it('convierte los errores de BD (adscripción) en errores del renglón', async () => {
      servidoresService.validarAlta
        .mockRejectedValueOnce(
          new BadRequestException('La dependencia no existe'),
        )
        .mockResolvedValueOnce(undefined);

      const resultado = await service.previsualizar(
        csv(
          renglon(),
          renglon({ curp: 'ZZZZ010101MMCPNA09', rfc: 'ZZZZ010101' }),
        ),
      );

      expect(resultado.filas[0].errores).toEqual(['La dependencia no existe']);
      expect(resultado.filas[1].errores).toEqual([]);
    });

    it('relanza errores inesperados', async () => {
      servidoresService.validarAlta.mockRejectedValue(new Error('BD caída'));
      await expect(service.previsualizar(csv(renglon()))).rejects.toThrow(
        'BD caída',
      );
    });
  });

  describe('confirmar', () => {
    const dosValidas = () =>
      csv(
        renglon(),
        renglon({ curp: 'ZZZZ010101MMCPNA09', rfc: 'ZZZZ010101' }),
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

    it('obligado=1 marca no obligado con motivo 3; cualquier otro valor, obligado', async () => {
      servidorModel.create.mockResolvedValue({ id: 10 });
      declaracionModel.create.mockResolvedValue({ id: 1 });

      await service.confirmar(
        csv(
          renglon({ obligado: '1' }),
          renglon({
            curp: 'ZZZZ010101MMCPNA09',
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
          tipoDependenciaId: 3,
          tipoDireccionId: 7,
          tipoDepartamentoId: null,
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
          honorarios: 1,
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
          renglon({ curp: 'ZZZZ010101MMCPNA09', rfc: 'ZZZZ010101' }),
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

    it('si al confirmar aparece un conflicto de CURP/RFC, solo falla ese renglón', async () => {
      // Previsualización: sin coincidencias; al confirmar: la CURP ya existe con otro RFC.
      servidorModel.findAll
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([existente({ rfc: 'OTRA010101' })]);

      const resultado = await service.confirmar(csv(renglon()), 1);

      expect(resultado.insertados).toBe(0);
      expect(resultado.fallidos[0]).toEqual({
        renglon: 2,
        mensaje:
          'La CURP ya existe con otro RFC (OTRA010101); no coincide con el RFC LOPA010101',
      });
      expect(transaction.rollback).toHaveBeenCalled();
      expect(declaracionModel.create).not.toHaveBeenCalled();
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
        'LOPA010101MMCPNA09',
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
        resumenEquivalencias: { automaticas: 3, porConfirmar: 0 },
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

    it('acepta claves ISSEMYM de 1 a 7 dígitos tal cual y rechaza otras', async () => {
      catalogos();
      const r = await service.previsualizar(
        excel([
          DATOS({ 17: 12345 }),
          DATOS({ 17: 'AB12', 2: 'XXXX010101', 4: 'XXXX010101MMCPNA09' }),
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

    it('las equivalencias por confirmar dejan el renglón con error y listan opciones', async () => {
      catalogos();
      const r = await service.previsualizar(
        excel([DATOS({ 13: 'DIR RECURSOS MATERIAL' })]),
      );
      expect(r.validas).toBe(0);
      expect(r.filas[0].errores).toEqual([
        expect.stringContaining(
          'DIRECCIÓN "DIR RECURSOS MATERIAL" no coincide',
        ),
      ]);
      expect(r.resumenEquivalencias.porConfirmar).toBe(1);
      const eq = r.equivalencias.find((e) => e.nivel === 'direccion')!;
      expect(eq).toMatchObject({
        estado: 'sugerida',
        catalogoId: 11,
        clave: '20001',
      });
    });

    it('con la equivalencia confirmada el renglón es válido y al confirmar se guarda', async () => {
      catalogos();
      servidorModel.create.mockResolvedValue({ id: 10 });
      declaracionModel.create.mockResolvedValue({ id: 1 });
      const opciones = {
        equivalencias: [
          {
            nivel: 'direccion' as const,
            clave: '20001',
            nombre: 'DIR RECURSOS MATERIAL',
            contexto: 'SECRETARIA DE ASUNTOS PARLAMENTARIOS',
            catalogoId: 11,
          },
        ],
      };
      const archivo = excel([DATOS({ 13: 'DIR RECURSOS MATERIAL' })]);
      const r = await service.previsualizar(archivo, opciones);
      expect(r.validas).toBe(1);
      expect(r.resumenEquivalencias.confirmadas).toBe(1);

      const res = await service.confirmar(archivo, 1, opciones);
      expect(res.equivalenciasGuardadas).toBe(1);
      expect(equivalenciaModel.create).toHaveBeenCalledWith({
        nivel: 'direccion',
        claveArchivo: '20001',
        nombreArchivo: 'DIR RECURSOS MATERIAL',
        contexto: 'SECRETARIA DE ASUNTOS PARLAMENTARIOS',
        catalogoId: 11,
      });
    });

    it('las equivalencias guardadas se aplican solas', async () => {
      catalogos();
      equivalenciaModel.findAll.mockResolvedValue([
        {
          nivel: 'direccion',
          claveArchivo: '20001',
          nombreArchivo: 'DIR RECURSOS MATERIAL',
          contexto: 'SECRETARIA DE ASUNTOS PARLAMENTARIOS',
          catalogoId: 11,
        },
      ]);
      const r = await service.previsualizar(
        excel([DATOS({ 13: 'DIR RECURSOS MATERIAL' })]),
      );
      expect(r.validas).toBe(1);
      expect(r.resumenEquivalencias).toEqual({
        automaticas: 3,
        confirmadas: 0,
        porConfirmar: 0,
      });
    });

    it('si falta una columna obligatoria avisa y permite elegir la columna a mano', async () => {
      catalogos();
      const titulos = TITULOS.map((t) =>
        t === 'PRIMER APELLIDO' ? 'APELIDO 1' : t,
      );
      const archivo = excel([DATOS()], titulos);
      const r = await service.previsualizar(archivo);
      expect(r.listo).toBe(false);
      expect(r.faltantes).toEqual(['primer_apellido']);
      expect(r.filas).toEqual([]);
      const campo = r.campos.find((c) => c.clave === 'primer_apellido')!;
      expect(campo.indice).toBeNull();
      expect(campo.sugerencia).toBe(6);
      await expect(service.confirmar(archivo, 1)).rejects.toThrow(
        'Primer apellido',
      );

      const manual = await service.previsualizar(archivo, {
        mapeo: { primer_apellido: 6 },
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
        expect.arrayContaining(['Falta el dato "NOMBRE"']),
      );
    });
  });

  it('el layout trae BOM, encabezado y un renglón de ejemplo', () => {
    const texto = service.layout().toString('utf-8');
    expect(texto.charCodeAt(0)).toBe(0xfeff);
    expect(texto.slice(1).split('\r\n')[0]).toBe(ENCABEZADO);
    expect(texto.split('\r\n')).toHaveLength(3);
  });
});
