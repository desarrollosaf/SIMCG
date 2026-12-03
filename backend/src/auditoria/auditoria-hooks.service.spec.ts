import type { Model, ModelStatic } from 'sequelize';
import { Audit } from '../database/models/audit.model';
import { Declaracion } from '../database/models/declaracion.model';
import { ServidorPublico } from '../database/models/servidor-publico.model';
import {
  AuditoriaHooksService,
  valoresCambiados,
  valoresCompletos,
} from './auditoria-hooks.service';
import { conContextoAuditoria } from './contexto-auditoria';
import { TIPO_SERVIDOR, TIPO_USUARIO } from './tipos';

type Hook = (...args: unknown[]) => unknown;

/** Registro falso con la misma forma que usa el servicio de una instancia de Sequelize. */
const registro = (
  actuales: Record<string, unknown>,
  previos: Record<string, unknown> = {},
  cambiados: string[] | false = [],
): Model =>
  ({
    dataValues: actuales,
    constructor: {
      rawAttributes: {
        id: { field: 'id' },
        nombre: { field: 'nombre' },
        primerApellido: { field: 'primer_apellido' },
        createdAt: { field: 'created_at' },
        updatedAt: { field: 'updated_at' },
        deletedAt: { field: 'deleted_at' },
      },
    },
    changed: () => cambiados,
    previous: (atributo: string) => previos[atributo],
    getDataValue: (atributo: string) => actuales[atributo],
  }) as unknown as Model;

describe('valoresCompletos', () => {
  it('usa nombres de columna y omite las marcas de tiempo', () => {
    const r = registro({
      id: 7,
      nombre: 'ANA',
      primerApellido: 'PÉREZ',
      createdAt: new Date(),
      updatedAt: new Date(),
      deletedAt: null,
    });
    expect(valoresCompletos(r)).toEqual({
      id: 7,
      nombre: 'ANA',
      primer_apellido: 'PÉREZ',
    });
  });
});

describe('valoresCambiados', () => {
  it('devuelve solo lo que cambió, anterior y nuevo, por columna', () => {
    const r = registro(
      { id: 7, nombre: 'ANA', primerApellido: 'LÓPEZ', updatedAt: 'x' },
      { nombre: 'ANA', primerApellido: 'PÉREZ', updatedAt: 'y' },
      ['nombre', 'primerApellido', 'updatedAt'],
    );
    // nombre figura como cambiado pero quedó igual: no cuenta.
    expect(valoresCambiados(r)).toEqual({
      anteriores: { primer_apellido: 'PÉREZ' },
      nuevos: { primer_apellido: 'LÓPEZ' },
    });
  });

  it('sin cambios devuelve vacío', () => {
    expect(valoresCambiados(registro({ id: 1 }, {}, false))).toEqual({
      anteriores: {},
      nuevos: {},
    });
  });

  it('representa lo nulo como null', () => {
    const r = registro({ nombre: 'A' }, {}, ['nombre']);
    expect(valoresCambiados(r)).toEqual({
      anteriores: { nombre: null },
      nuevos: { nombre: 'A' },
    });
  });
});

const auditCreate = jest.fn();
const llamada = (n: number): unknown[] =>
  auditCreate.mock.calls[n] as unknown[];

describe('AuditoriaHooksService', () => {
  const auditModel = { create: auditCreate, sequelize: { id: 'principal' } };
  let hooks: Map<string, Hook>;
  let modelo: ModelStatic<Model>;
  let servicio: AuditoriaHooksService;

  beforeEach(() => {
    jest.clearAllMocks();
    auditModel.create.mockResolvedValue({});
    hooks = new Map();
    modelo = {
      addHook: jest.fn((nombre: string, _id: string, fn: Hook) => {
        hooks.set(nombre, fn);
      }),
    } as unknown as ModelStatic<Model>;
    servicio = new AuditoriaHooksService(
      auditModel as unknown as typeof Audit,
      modelo as unknown as typeof ServidorPublico,
      modelo as unknown as typeof Declaracion,
    );
    servicio.enganchar(modelo, TIPO_SERVIDOR);
  });

  const contexto = {
    usuarioId: 12,
    ip: '10.0.0.5',
    url: 'https://sitio/api/servidores/7',
    userAgent: 'Mozilla',
  };

  it('onModuleInit engancha los dos modelos', () => {
    const addHook = modelo.addHook as unknown as jest.Mock;
    addHook.mockClear();
    servicio.onModuleInit();
    // 7 hooks por modelo, 2 modelos.
    expect(addHook).toHaveBeenCalledTimes(14);
  });

  it('las operaciones masivas pasan a registro por registro', () => {
    for (const nombre of [
      'beforeBulkCreate',
      'beforeBulkUpdate',
      'beforeBulkDestroy',
    ]) {
      const opciones: Record<string, unknown> = {};
      if (nombre === 'beforeBulkCreate') hooks.get(nombre)!([], opciones);
      else hooks.get(nombre)!(opciones);
      expect(opciones.individualHooks).toBe(true);
    }
  });

  it('alta: registra created con todos los valores y el contexto de la petición', async () => {
    const r = registro({ id: 7, nombre: 'ANA', createdAt: 'x' });
    await conContextoAuditoria({ ...contexto }, () =>
      hooks.get('afterCreate')!(r, {}),
    );

    expect(auditModel.create).toHaveBeenCalledWith(
      {
        userType: TIPO_USUARIO,
        userId: 12,
        event: 'created',
        auditableType: TIPO_SERVIDOR,
        auditableId: 7,
        oldValues: '[]',
        newValues: JSON.stringify({ id: 7, nombre: 'ANA' }),
        url: contexto.url,
        ipAddress: '10.0.0.5',
        userAgent: 'Mozilla',
      },
      { transaction: undefined },
    );
  });

  it('edición: registra updated solo con los campos cambiados', async () => {
    const r = registro({ id: 7, nombre: 'BETO' }, { nombre: 'ANA' }, [
      'nombre',
    ]);
    await conContextoAuditoria({ ...contexto }, async () => {
      await hooks.get('beforeUpdate')!(r);
      await hooks.get('afterUpdate')!(r, {});
    });

    const datos = llamada(0)[0] as Record<string, unknown>;
    expect(datos.event).toBe('updated');
    expect(datos.oldValues).toBe(JSON.stringify({ nombre: 'ANA' }));
    expect(datos.newValues).toBe(JSON.stringify({ nombre: 'BETO' }));
  });

  it('edición masiva: usa lo visto antes de guardar si el guardado limpió los cambios', async () => {
    const antes = registro({ id: 7, nombre: 'BETO' }, { nombre: 'ANA' }, [
      'nombre',
    ]);
    await hooks.get('beforeUpdate')!(antes);
    // Después de guardar, Sequelize ya no reporta cambios.
    const despues = antes as unknown as { changed: () => false };
    despues.changed = () => false;
    await hooks.get('afterUpdate')!(antes, {});

    const datos = llamada(0)[0] as Record<string, unknown>;
    expect(datos.newValues).toBe(JSON.stringify({ nombre: 'BETO' }));
  });

  it('edición sin cambios reales no escribe nada', async () => {
    const r = registro({ id: 7, nombre: 'ANA' }, { nombre: 'ANA' }, ['nombre']);
    await hooks.get('beforeUpdate')!(r);
    await hooks.get('afterUpdate')!(r, {});
    expect(auditModel.create).not.toHaveBeenCalled();
  });

  it('borrado: registra deleted con los valores anteriores y new_values vacío', async () => {
    const r = registro({ id: 7, nombre: 'ANA', deletedAt: 'x' });
    await conContextoAuditoria({ ...contexto }, () =>
      hooks.get('afterDestroy')!(r, {}),
    );

    const datos = llamada(0)[0] as Record<string, unknown>;
    expect(datos.event).toBe('deleted');
    expect(datos.oldValues).toBe(JSON.stringify({ id: 7, nombre: 'ANA' }));
    expect(datos.newValues).toBe('[]');
  });

  it('fuera de una petición se guarda sin usuario', async () => {
    await hooks.get('afterCreate')!(registro({ id: 1 }), {});
    const datos = llamada(0)[0] as Record<string, unknown>;
    expect(datos.userId).toBeNull();
    expect(datos.userType).toBeNull();
    expect(datos.ipAddress).toBeNull();
  });

  it('usa la transacción solo si es de la conexión de audits', async () => {
    const propia = { sequelize: auditModel.sequelize };
    const ajena = { sequelize: { id: 'declaranet' } };
    await hooks.get('afterCreate')!(registro({ id: 1 }), {
      transaction: propia,
    });
    await hooks.get('afterCreate')!(registro({ id: 2 }), {
      transaction: ajena,
    });
    expect(llamada(0)[1]).toEqual({ transaction: propia });
    expect(llamada(1)[1]).toEqual({
      transaction: undefined,
    });
  });

  it('si la bitácora falla no rompe la operación', async () => {
    auditModel.create.mockRejectedValue(new Error('BD caída'));
    await expect(
      hooks.get('afterCreate')!(registro({ id: 1 }), {}),
    ).resolves.toBeUndefined();
  });
});

describe('booleanos', () => {
  it('se guardan como 1 / 0, igual que el sistema viejo', () => {
    expect(valoresCompletos(registro({ id: 1, nombre: true }))).toEqual({
      id: 1,
      nombre: 1,
    });
    expect(
      valoresCambiados(
        registro({ nombre: false }, { nombre: true }, ['nombre']),
      ),
    ).toEqual({ anteriores: { nombre: 1 }, nuevos: { nombre: 0 } });
  });
});
