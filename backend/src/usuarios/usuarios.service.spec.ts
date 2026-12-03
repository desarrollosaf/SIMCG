import { RegistroAuditoriaService } from '../auditoria/registro-auditoria.service';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { getConnectionToken, getModelToken } from '@nestjs/sequelize';
import { Test } from '@nestjs/testing';
import { Folio } from '../database/models/folio.model';
import {
  MODEL_TYPE_USER,
  ModelHasRole,
} from '../database/models/model-has-role.model';
import { Rol } from '../database/models/rol.model';
import { ServidorPublico } from '../database/models/servidor-publico.model';
import { User } from '../database/models/user.model';
import { PdfService } from '../documentos/pdf.service';
import { PlantillasService } from '../documentos/plantillas.service';
import { AccesoDto } from './dto/acceso.dto';
import { UsuariosService } from './usuarios.service';

describe('UsuariosService', () => {
  const registroAuditoria = {
    registrar: jest.fn().mockResolvedValue(undefined),
  };
  let service: UsuariosService;

  const transaction = { id: 'tx' };
  const sequelize = {
    transaction: jest.fn((cb: (t: unknown) => unknown) => cb(transaction)),
    query: jest.fn(),
  };
  const userModel = {
    findOne: jest.fn(),
    findByPk: jest.fn(),
    findAll: jest.fn(),
  };
  const servidorModel = { findOne: jest.fn() };
  const modelHasRoleModel = {
    findOne: jest.fn(),
    findAll: jest.fn(),
    destroy: jest.fn(),
    create: jest.fn(),
  };
  const rolModel = { findOne: jest.fn() };
  const folioModel = { create: jest.fn(), findOne: jest.fn() };
  const pdf = { generar: jest.fn() };
  const plantillas = { renderizar: jest.fn() };

  const dto: AccesoDto = {
    curp: 'AAAA010101HMCAAA01',
    rol: 'Consulta',
  };

  const filaUsuario = (id: number) => ({
    id,
    name: 'cuenta',
    email: 'u@correo.com',
    verificacion: true,
    servidor: {
      nombre: 'ANA',
      primerApellido: 'LOPEZ',
      segundoApellido: null,
      curp: dto.curp,
      dependencia: { nombre: 'Contraloría' },
      direccion: { nombre: 'Dirección Jurídica' },
      departamento: { nombre: 'Departamento de Enlace' },
    },
  });

  beforeEach(async () => {
    jest.clearAllMocks();
    folioModel.findOne.mockReset();
    modelHasRoleModel.findAll.mockReset();
    modelHasRoleModel.findOne.mockReset();
    const modulo = await Test.createTestingModule({
      providers: [
        UsuariosService,
        { provide: getConnectionToken(), useValue: sequelize },
        { provide: getModelToken(User), useValue: userModel },
        { provide: getModelToken(ServidorPublico), useValue: servidorModel },
        { provide: getModelToken(ModelHasRole), useValue: modelHasRoleModel },
        { provide: getModelToken(Rol), useValue: rolModel },
        { provide: getModelToken(Folio), useValue: folioModel },
        { provide: PdfService, useValue: pdf },
        { provide: PlantillasService, useValue: plantillas },
        { provide: RegistroAuditoriaService, useValue: registroAuditoria },
      ],
    }).compile();
    service = modulo.get(UsuariosService);
  });

  describe('candidato', () => {
    const servidor = {
      id: 10,
      nombre: 'ANA',
      primerApellido: 'LOPEZ',
      segundoApellido: 'DIAZ',
      rfc: 'LODA010101',
      homoclave: 'AB1',
      cargo: 'Analista',
      deletedAt: null,
      dependencia: { nombre: 'Contraloría' },
      direccion: { nombre: 'Dirección de Auditoría' },
    };

    it('busca por CURP incluyendo servidores dados de baja', async () => {
      servidorModel.findOne.mockResolvedValue(null);

      const r = await service.candidato(dto.curp, 1);

      expect(r).toEqual({ curp: dto.curp, estado: 'NO_EXISTE' });
      expect(servidorModel.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { curp: dto.curp },
          paranoid: false,
        }),
      );
    });

    it('marca DADO_DE_BAJA si el servidor está borrado', async () => {
      servidorModel.findOne.mockResolvedValue({
        ...servidor,
        deletedAt: new Date(),
      });

      const r = await service.candidato(dto.curp, 1);

      expect(r.estado).toBe('DADO_DE_BAJA');
      expect(userModel.findOne).not.toHaveBeenCalled();
    });

    it('marca SIN_CUENTA si no tiene usuario en Declaranet', async () => {
      servidorModel.findOne.mockResolvedValue(servidor);
      userModel.findOne.mockResolvedValue(null);

      const r = await service.candidato(dto.curp, 1);

      expect(r.estado).toBe('SIN_CUENTA');
    });

    it('marca SIN_ACCESO con sus datos si tiene cuenta pero ningún rol', async () => {
      servidorModel.findOne.mockResolvedValue(servidor);
      userModel.findOne.mockResolvedValue({
        id: 55,
        email: 'ana@correo.com',
        verificacion: false,
      });
      modelHasRoleModel.findOne.mockResolvedValue(null);

      const r = await service.candidato(dto.curp, 1);

      expect(r).toMatchObject({
        estado: 'SIN_ACCESO',
        usuarioId: 55,
        correo: 'ana@correo.com',
        rol: null,
        esPropio: false,
        servidor: {
          nombreCompleto: 'ANA LOPEZ DIAZ',
          rfc: 'LODA010101AB1',
          dependencia: 'Contraloría',
          direccion: 'Dirección de Auditoría',
          cargo: 'Analista',
        },
      });
    });

    it('marca CON_ACCESO con el rol vigente y detecta al propio administrador', async () => {
      servidorModel.findOne.mockResolvedValue(servidor);
      userModel.findOne.mockResolvedValue({
        id: 1,
        email: 'admin@correo.com',
        verificacion: true,
      });
      modelHasRoleModel.findOne.mockResolvedValue({
        rol: { name: 'Administrador' },
      });

      const r = await service.candidato(dto.curp, 1);

      expect(r).toMatchObject({
        estado: 'CON_ACCESO',
        rol: 'Administrador',
        esPropio: true,
      });
    });

    it('no cuenta como acceso si el usuario no está verificado', async () => {
      servidorModel.findOne.mockResolvedValue(servidor);
      userModel.findOne.mockResolvedValue({
        id: 55,
        email: 'a@b.com',
        verificacion: false,
      });
      modelHasRoleModel.findOne.mockResolvedValue({
        rol: { name: 'Consulta' },
      });

      const r = await service.candidato(dto.curp, 1);

      expect(r.estado).toBe('SIN_ACCESO');
    });
  });

  describe('darAcceso', () => {
    it('responde 404 si no existe el servidor público', async () => {
      servidorModel.findOne.mockResolvedValue(null);

      await expect(service.darAcceso(dto, 1)).rejects.toThrow(
        new NotFoundException('No existe registro del servidor público'),
      );
      expect(modelHasRoleModel.create).not.toHaveBeenCalled();
    });

    it('responde 404 si el servidor no tiene usuario en Declaranet', async () => {
      servidorModel.findOne.mockResolvedValue({ id: 10 });
      userModel.findOne.mockResolvedValue(null);

      await expect(service.darAcceso(dto, 1)).rejects.toThrow(
        new NotFoundException(
          'El servidor público no tiene usuario en Declaranet',
        ),
      );
      expect(folioModel.create).not.toHaveBeenCalled();
    });

    it('responde 400 si el administrador intenta cambiar su propio rol', async () => {
      servidorModel.findOne.mockResolvedValue({ id: 10 });
      userModel.findOne.mockResolvedValue({ id: 1, update: jest.fn() });

      await expect(service.darAcceso(dto, 1)).rejects.toThrow(
        new BadRequestException('No puedes cambiar tu propio rol'),
      );
      expect(modelHasRoleModel.destroy).not.toHaveBeenCalled();
      expect(modelHasRoleModel.create).not.toHaveBeenCalled();
    });

    it('verifica al usuario, reemplaza su rol y crea el folio consecutivo', async () => {
      const user = { id: 55, update: jest.fn() };
      servidorModel.findOne.mockResolvedValue({ id: 10 });
      userModel.findOne.mockResolvedValue(user);
      rolModel.findOne.mockResolvedValue({ id: 3, name: 'Consulta' });
      sequelize.query.mockResolvedValue([{ maximo: '19' }]);
      userModel.findByPk.mockResolvedValue(filaUsuario(55));

      const resultado = await service.darAcceso(dto, 1);

      expect(servidorModel.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { curp: dto.curp },
        }),
      );
      expect(user.update).toHaveBeenCalledWith(
        { verificacion: true },
        { transaction },
      );
      expect(modelHasRoleModel.destroy).toHaveBeenCalledWith({
        where: { modelType: MODEL_TYPE_USER, modelId: 55 },
        transaction,
      });
      expect(modelHasRoleModel.create).toHaveBeenCalledWith(
        { roleId: 3, modelType: MODEL_TYPE_USER, modelId: 55 },
        { transaction },
      );
      expect(
        modelHasRoleModel.destroy.mock.invocationCallOrder[0],
      ).toBeLessThan(modelHasRoleModel.create.mock.invocationCallOrder[0]);
      expect(folioModel.create).toHaveBeenCalledWith(
        {
          foliosableId: 55,
          foliosableType: MODEL_TYPE_USER,
          noFolio: '20',
          tipoOficioId: 1,
        },
        { transaction },
      );
      expect(resultado).toMatchObject({
        id: 55,
        nombre: 'ANA LOPEZ',
        dependencia: 'Contraloría',
        roles: ['Consulta'],
      });
      expect(JSON.stringify(resultado)).not.toContain('password');
    });

    it('arranca el folio en 1 si la tabla está vacía', async () => {
      servidorModel.findOne.mockResolvedValue({ id: 10 });
      userModel.findOne.mockResolvedValue({ id: 55, update: jest.fn() });
      rolModel.findOne.mockResolvedValue({ id: 3 });
      sequelize.query.mockResolvedValue([{ maximo: null }]);
      userModel.findByPk.mockResolvedValue(filaUsuario(55));

      await service.darAcceso(dto, 1);

      expect(folioModel.create).toHaveBeenCalledWith(
        expect.objectContaining({ noFolio: '1' }),
        { transaction },
      );
    });
  });
  it('no duplica el folio si el usuario ya tiene uno de ficha', async () => {
    servidorModel.findOne.mockResolvedValue({ id: 10 });
    userModel.findOne.mockResolvedValue({ id: 55, update: jest.fn() });
    rolModel.findOne.mockResolvedValue({ id: 3 });
    folioModel.findOne.mockResolvedValue({ id: 7, noFolio: '12' });
    userModel.findByPk.mockResolvedValue(filaUsuario(55));

    await service.darAcceso(dto, 1);

    expect(folioModel.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          foliosableId: 55,
          foliosableType: MODEL_TYPE_USER,
          tipoOficioId: 1,
        },
      }),
    );
    expect(folioModel.create).not.toHaveBeenCalled();
    expect(sequelize.query).not.toHaveBeenCalled();
  });

  describe('baja', () => {
    it('no permite que el administrador se dé de baja a sí mismo', async () => {
      await expect(service.baja(1, 1)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(sequelize.transaction).not.toHaveBeenCalled();
    });

    it('responde 404 si el usuario no existe', async () => {
      userModel.findByPk = jest.fn().mockResolvedValue(null);

      await expect(service.baja(99, 1)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('pone verificacion en 0 y quita todos los roles sin borrar el registro', async () => {
      const user = { id: 8, update: jest.fn(), destroy: jest.fn() };
      userModel.findByPk = jest.fn().mockResolvedValue(user);
      modelHasRoleModel.findAll.mockResolvedValue([
        { rol: { name: 'Consulta' } },
      ]);

      await service.baja(8, 1);

      expect(user.update).toHaveBeenCalledWith(
        { verificacion: false },
        { transaction },
      );
      expect(modelHasRoleModel.destroy).toHaveBeenCalledWith({
        where: { modelType: MODEL_TYPE_USER, modelId: 8 },
        transaction,
      });
      expect(user.destroy).not.toHaveBeenCalled();
      expect(registroAuditoria.registrar).toHaveBeenCalledWith(
        expect.objectContaining({
          evento: 'access_revoked',
          auditableId: 8,
          usuarioId: 1,
          anteriores: { rol: 'Consulta' },
        }),
      );
    });
  });

  describe('bitácora de accesos', () => {
    const preparar = (verificado: boolean, rolActual: string | null) => {
      const user = { id: 55, verificacion: verificado, update: jest.fn() };
      servidorModel.findOne.mockResolvedValue({ id: 10 });
      userModel.findOne.mockResolvedValue(user);
      rolModel.findOne.mockResolvedValue({ id: 3, name: 'Consulta' });
      modelHasRoleModel.findAll.mockResolvedValue(
        rolActual ? [{ rol: { name: rolActual } }] : [],
      );
      userModel.findByPk.mockResolvedValue(filaUsuario(55));
    };

    it('un usuario sin acceso queda registrado como acceso otorgado', async () => {
      preparar(false, null);
      await service.darAcceso(dto, 1);
      expect(registroAuditoria.registrar).toHaveBeenCalledWith(
        expect.objectContaining({
          evento: 'access_granted',
          auditableId: 55,
          usuarioId: 1,
          nuevos: { rol: dto.rol },
        }),
      );
    });

    it('un usuario con otro rol queda registrado como cambio de rol', async () => {
      preparar(true, 'Registro');
      await service.darAcceso({ ...dto, rol: 'Consulta' }, 1);
      expect(registroAuditoria.registrar).toHaveBeenCalledWith(
        expect.objectContaining({
          evento: 'role_changed',
          anteriores: { rol: 'Registro' },
          nuevos: { rol: 'Consulta' },
        }),
      );
    });

    it('si el rol no cambia no se registra nada', async () => {
      preparar(true, dto.rol);
      await service.darAcceso(dto, 1);
      expect(registroAuditoria.registrar).not.toHaveBeenCalled();
    });
  });

  describe('listar', () => {
    it('devuelve vacío si nadie tiene rol', async () => {
      modelHasRoleModel.findAll.mockResolvedValue([]);

      await expect(service.listar()).resolves.toEqual([]);
    });

    it('arma las filas sin exponer datos sensibles', async () => {
      modelHasRoleModel.findAll.mockResolvedValue([
        { modelId: 5, rol: { name: 'Registro' } },
      ]);
      userModel.findAll = jest.fn().mockResolvedValue([filaUsuario(5)]);

      const filas = await service.listar();

      expect(filas).toEqual([
        {
          id: 5,
          nombre: 'ANA LOPEZ',
          curp: dto.curp,
          dependencia: 'Contraloría',
          direccion: 'Dirección Jurídica',
          departamento: 'Departamento de Enlace',
          email: 'u@correo.com',
          roles: ['Registro'],
          verificacion: true,
        },
      ]);
    });
  });

  describe('fichaPdf', () => {
    const userFicha = {
      id: 55,
      email: 'ana@correo.com',
      servidor: {
        nombre: 'ana',
        primerApellido: 'lópez',
        segundoApellido: null,
        curp: 'aaaa010101hmcaaa01',
        dependencia: { nombre: 'Contraloría' },
        direccion: { nombre: 'Dirección <Jurídica>' },
      },
    };

    it('responde 404 si el usuario no existe', async () => {
      userModel.findByPk.mockResolvedValue(null);

      await expect(service.fichaPdf(9)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(pdf.generar).not.toHaveBeenCalled();
    });

    it('responde 400 si el usuario no tiene rol', async () => {
      userModel.findByPk.mockResolvedValue(userFicha);
      modelHasRoleModel.findOne.mockResolvedValue(null);

      await expect(service.fichaPdf(55)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(folioModel.create).not.toHaveBeenCalled();
    });

    it('crea el folio si no tiene y genera el PDF A4 con año y relleno del folio', async () => {
      userModel.findByPk.mockResolvedValue(userFicha);
      modelHasRoleModel.findOne.mockResolvedValue({
        rol: { name: 'Consulta' },
      });
      sequelize.query.mockResolvedValue([{ maximo: '19' }]);
      folioModel.create.mockResolvedValue({
        noFolio: '20',
        createdAt: new Date('2026-06-10T12:00:00Z'),
      });
      plantillas.renderizar.mockReturnValue('<html></html>');
      pdf.generar.mockResolvedValue(Buffer.from('%PDF'));

      const buffer = await service.fichaPdf(55);

      expect(folioModel.create).toHaveBeenCalledWith(
        expect.objectContaining({ noFolio: '20', tipoOficioId: 1 }),
        { transaction },
      );
      const [nombre, datos] = plantillas.renderizar.mock.calls[0] as [
        string,
        Record<string, string>,
      ];
      expect(nombre).toBe('ficha-usuario');
      expect(datos).toMatchObject({
        numeroOficio: 'CPL/DSP/MCG/0020/2026',
        nombre: 'ANA LÓPEZ',
        curp: 'AAAA010101HMCAAA01',
        email: 'ana@correo.com',
        rol: 'CONSULTA',
        dependencia: 'CONTRALORÍA',
        adscripcion: 'ADSCRITO A LA DIRECCIÓN &lt;JURÍDICA&gt; <br />',
      });
      expect(pdf.generar).toHaveBeenCalledWith(
        '<html></html>',
        expect.objectContaining({ formato: 'A4' }),
      );
      expect(buffer.toString()).toBe('%PDF');
    });

    it('reutiliza el folio existente sin crear otro', async () => {
      userModel.findByPk.mockResolvedValue(userFicha);
      modelHasRoleModel.findOne.mockResolvedValue({
        rol: { name: 'Consulta' },
      });
      folioModel.findOne.mockResolvedValue({
        noFolio: '5',
        createdAt: new Date('2024-02-01T12:00:00Z'),
      });
      pdf.generar.mockResolvedValue(Buffer.from('%PDF'));

      await service.fichaPdf(55);

      expect(folioModel.create).not.toHaveBeenCalled();
      expect(plantillas.renderizar).toHaveBeenCalledWith(
        'ficha-usuario',
        expect.objectContaining({ numeroOficio: 'CPL/DSP/MCG/0005/2024' }),
      );
    });
  });
});
