import { ConflictException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { ROL_ADMINISTRADOR } from '../roles/roles.constants';
import { GuardarLugarIpDto } from './dto/lugar-ip.dto';
import { LugaresController } from './lugares.controller';
import { LugaresService } from './lugares.service';

describe('LugaresService', () => {
  const fila = (id: number, nombre: string, ipORango: string) => ({
    id,
    nombre,
    ipORango,
    update: jest.fn().mockImplementation(function (
      this: Record<string, unknown>,
      datos: Record<string, unknown>,
    ) {
      Object.assign(this, datos);
      return Promise.resolve(this);
    }),
    destroy: jest.fn().mockResolvedValue(undefined),
  });
  const lugarModel = {
    count: jest.fn(),
    bulkCreate: jest.fn(),
    findAll: jest.fn(),
    findAndCountAll: jest.fn(),
    findByPk: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
  };
  const entorno: Record<string, string> = {};
  const config = { get: (clave: string) => entorno[clave] };
  let servicio: LugaresService;

  beforeEach(() => {
    jest.clearAllMocks();
    for (const k of Object.keys(entorno)) delete entorno[k];
    servicio = new LugaresService(lugarModel as never, config as never);
  });

  describe('carga inicial desde el .env', () => {
    it('con la tabla vacía crea un lugar por IP del .env', async () => {
      lugarModel.count.mockResolvedValue(0);
      entorno['AUDITORIA_IPS_SAF'] = '1.1.1.1, 2.2.2.2';
      entorno['AUDITORIA_IPS_CONTRALORIA'] = '3.3.3.3';
      await expect(servicio.cargarDesdeEnv()).resolves.toBe(3);
      expect(lugarModel.bulkCreate).toHaveBeenCalledWith([
        { nombre: 'SAF', ipORango: '1.1.1.1' },
        { nombre: 'SAF', ipORango: '2.2.2.2' },
        { nombre: 'CONTRALORÍA', ipORango: '3.3.3.3' },
      ]);
    });
    it('si ya hubo lugares (aunque estén borrados) no vuelve a cargar', async () => {
      lugarModel.count.mockResolvedValue(2);
      entorno['AUDITORIA_IPS_SAF'] = '1.1.1.1';
      await expect(servicio.cargarDesdeEnv()).resolves.toBe(0);
      expect(lugarModel.count).toHaveBeenCalledWith({ paranoid: false });
      expect(lugarModel.bulkCreate).not.toHaveBeenCalled();
    });
    it('sin variables en el .env no crea nada', async () => {
      lugarModel.count.mockResolvedValue(0);
      await expect(servicio.cargarDesdeEnv()).resolves.toBe(0);
      expect(lugarModel.bulkCreate).not.toHaveBeenCalled();
    });
    it('si la tabla no existe el arranque no falla', async () => {
      lugarModel.count.mockRejectedValue(new Error("Table doesn't exist"));
      await expect(servicio.onModuleInit()).resolves.toBeUndefined();
    });
  });

  describe('catálogo y resolución', () => {
    it('usa el catálogo en caché y lo refresca después de editar', async () => {
      lugarModel.findAll.mockResolvedValue([fila(1, 'SAF', '1.1.1.1')]);
      await expect(servicio.resolver('1.1.1.1')).resolves.toBe('SAF');
      await servicio.resolver('9.9.9.9');
      expect(lugarModel.findAll).toHaveBeenCalledTimes(1);

      lugarModel.findOne.mockResolvedValue(null);
      lugarModel.create.mockResolvedValue(fila(2, 'Sede', '9.9.0.0/16'));
      await servicio.crear({ nombre: 'Sede', ipORango: '9.9.0.0/16' });
      lugarModel.findAll.mockResolvedValue([
        fila(1, 'SAF', '1.1.1.1'),
        fila(2, 'Sede', '9.9.0.0/16'),
      ]);
      await expect(servicio.resolver('9.9.9.9')).resolves.toBe('Sede');
      expect(lugarModel.findAll).toHaveBeenCalledTimes(2);
    });
    it('sin coincidencia: red interna o desconocido', async () => {
      lugarModel.findAll.mockResolvedValue([]);
      await expect(servicio.resolver('192.168.1.5')).resolves.toBe(
        'Red interna',
      );
      await expect(servicio.resolver('8.8.8.8')).resolves.toBe('Desconocido');
    });
  });

  describe('CRUD', () => {
    it('lista ordenado por nombre', async () => {
      lugarModel.findAll.mockResolvedValue([fila(1, 'SAF', '1.1.1.1')]);
      await expect(servicio.listar()).resolves.toEqual([
        { id: 1, nombre: 'SAF', ipORango: '1.1.1.1' },
      ]);
    });
    it('no deja repetir la IP o el rango', async () => {
      lugarModel.findOne.mockResolvedValue(fila(1, 'SAF', '1.1.1.1'));
      await expect(
        servicio.crear({ nombre: 'Otro', ipORango: '1.1.1.1' }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(lugarModel.create).not.toHaveBeenCalled();
    });
    it('al editar permite conservar su propia IP', async () => {
      const lugar = fila(1, 'SAF', '1.1.1.1');
      lugarModel.findByPk.mockResolvedValue(lugar);
      lugarModel.findOne.mockResolvedValue(lugar);
      await expect(
        servicio.actualizar(1, { nombre: 'SAF Toluca', ipORango: '1.1.1.1' }),
      ).resolves.toEqual({ id: 1, nombre: 'SAF Toluca', ipORango: '1.1.1.1' });
    });
    it('editar o borrar un lugar que no existe es 404', async () => {
      lugarModel.findByPk.mockResolvedValue(null);
      await expect(
        servicio.actualizar(9, { nombre: 'X', ipORango: '1.1.1.1' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(servicio.eliminar(9)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
    it('eliminar es borrado lógico', async () => {
      const lugar = fila(1, 'SAF', '1.1.1.1');
      lugarModel.findByPk.mockResolvedValue(lugar);
      await servicio.eliminar(1);
      expect(lugar.destroy).toHaveBeenCalled();
    });
  });
});

describe('LugaresController', () => {
  it('solo el Administrador puede usarlo', () => {
    expect(Reflect.getMetadata(ROLES_KEY, LugaresController)).toEqual([
      ROL_ADMINISTRADOR,
    ]);
    expect(
      (Reflect.getMetadata(GUARDS_METADATA, LugaresController) as unknown[])
        .length,
    ).toBe(2);
  });
});

describe('GuardarLugarIpDto', () => {
  const validar = (datos: object) =>
    validate(plainToInstance(GuardarLugarIpDto, datos));

  it('acepta IP, CIDR y recorta espacios', async () => {
    await expect(
      validar({ nombre: ' SAF ', ipORango: ' 187.190.1.10 ' }),
    ).resolves.toHaveLength(0);
    await expect(
      validar({ nombre: 'Sede', ipORango: '10.0.0.0/8' }),
    ).resolves.toHaveLength(0);
    expect(
      plainToInstance(GuardarLugarIpDto, {
        nombre: ' SAF ',
        ipORango: ' 1.1.1.1 ',
      }),
    ).toMatchObject({ nombre: 'SAF', ipORango: '1.1.1.1' });
  });

  it.each([
    { nombre: '', ipORango: '1.1.1.1' },
    { nombre: 'X', ipORango: '999.1.1.1' },
    { nombre: 'X', ipORango: '10.0.0.0/40' },
    { nombre: 'X', ipORango: 'hola' },
    { nombre: 'X' },
    { ipORango: '1.1.1.1' },
  ])('rechaza %j', async (datos) => {
    expect((await validar(datos)).length).toBeGreaterThan(0);
  });
});
