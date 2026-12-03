import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import type { Model, ModelStatic, Transaction } from 'sequelize';
import { Audit } from '../database/models/audit.model';
import { Declaracion } from '../database/models/declaracion.model';
import { ServidorPublico } from '../database/models/servidor-publico.model';
import { contextoActual } from './contexto-auditoria';
import {
  EventoAuditoria,
  TIPO_DECLARACION,
  TIPO_SERVIDOR,
  TIPO_USUARIO,
} from './tipos';

type Valores = Record<string, unknown>;
interface OpcionesHook {
  transaction?: Transaction | null;
  individualHooks?: boolean;
}

const NOMBRE_HOOK = 'auditoria';
// Las marcas de tiempo no se auditan (owen-it tampoco las guarda).
const EXCLUIDOS = new Set(['createdAt', 'updatedAt', 'deletedAt']);

const igual = (a: unknown, b: unknown): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

// El sistema viejo guardaba los booleanos como 1 / 0 (columnas tinyint).
const comoLaravel = (valor: unknown): unknown =>
  typeof valor === 'boolean' ? Number(valor) : valor;

const columna = (instancia: Model, atributo: string): string => {
  const modelo = instancia.constructor as ModelStatic<Model>;
  return modelo.rawAttributes?.[atributo]?.field ?? atributo;
};

/** Todos los valores del registro, con el nombre de columna de la tabla. */
export function valoresCompletos(instancia: Model): Valores {
  const salida: Valores = {};
  for (const [atributo, valor] of Object.entries(
    instancia.dataValues as Valores,
  )) {
    if (EXCLUIDOS.has(atributo) || valor === undefined) continue;
    salida[columna(instancia, atributo)] = comoLaravel(valor);
  }
  return salida;
}

/** Solo los campos que cambiaron: valor anterior y nuevo, por nombre de columna. */
export function valoresCambiados(instancia: Model): {
  anteriores: Valores;
  nuevos: Valores;
} {
  const anteriores: Valores = {};
  const nuevos: Valores = {};
  const cambiados = instancia.changed();
  for (const atributo of cambiados || []) {
    if (EXCLUIDOS.has(atributo)) continue;
    const antes: unknown = instancia.previous(atributo);
    const despues: unknown = instancia.getDataValue(atributo);
    if (igual(antes, despues)) continue;
    const nombre = columna(instancia, atributo);
    anteriores[nombre] = comoLaravel(antes ?? null);
    nuevos[nombre] = comoLaravel(despues ?? null);
  }
  return { anteriores, nuevos };
}

// Formato de owen-it: "[]" cuando no hay valores.
const aJson = (valores: Valores): string =>
  Object.keys(valores).length ? JSON.stringify(valores) : '[]';

/**
 * Bitácora `audits` (formato owen-it/laravel-auditing, la que lee el sistema viejo):
 * un registro por cada alta, edición o borrado de ServidorPublico y Declaracion,
 * sin importar desde qué servicio se haga. Se engancha a los hooks de Sequelize de
 * los dos modelos; el usuario, la IP y la URL salen del contexto de la petición.
 */
@Injectable()
export class AuditoriaHooksService implements OnModuleInit {
  private readonly logger = new Logger(AuditoriaHooksService.name);
  // Cambios vistos antes de guardar, por si el guardado los limpia (actualización masiva).
  private readonly previos = new WeakMap<Model, [Valores, Valores]>();

  constructor(
    @InjectModel(Audit) private readonly auditModel: typeof Audit,
    @InjectModel(ServidorPublico)
    private readonly servidorModel: typeof ServidorPublico,
    @InjectModel(Declaracion, 'declaranet')
    private readonly declaracionModel: typeof Declaracion,
  ) {}

  onModuleInit(): void {
    this.enganchar(this.servidorModel, TIPO_SERVIDOR);
    this.enganchar(this.declaracionModel, TIPO_DECLARACION);
  }

  enganchar(modelo: ModelStatic<Model>, tipo: string): void {
    // Las operaciones masivas (Model.update/destroy/bulkCreate) no traen los
    // valores anteriores: se pasan a modo registro por registro para auditarlas.
    const individual = (opciones: unknown) => {
      (opciones as OpcionesHook).individualHooks = true;
    };
    modelo.addHook('beforeBulkCreate', NOMBRE_HOOK, (_i, opciones) =>
      individual(opciones),
    );
    modelo.addHook('beforeBulkUpdate', NOMBRE_HOOK, (opciones) =>
      individual(opciones),
    );
    modelo.addHook('beforeBulkDestroy', NOMBRE_HOOK, (opciones) =>
      individual(opciones),
    );

    modelo.addHook('afterCreate', NOMBRE_HOOK, async (instancia, opciones) => {
      await this.registrar(
        tipo,
        'created',
        instancia,
        {},
        valoresCompletos(instancia),
        opciones as OpcionesHook,
      );
    });
    modelo.addHook('beforeUpdate', NOMBRE_HOOK, (instancia) => {
      const { anteriores, nuevos } = valoresCambiados(instancia);
      this.previos.set(instancia, [anteriores, nuevos]);
    });
    modelo.addHook('afterUpdate', NOMBRE_HOOK, async (instancia, opciones) => {
      const registro = instancia;
      let { anteriores, nuevos } = valoresCambiados(registro);
      if (!Object.keys(nuevos).length) {
        [anteriores, nuevos] = this.previos.get(registro) ?? [{}, {}];
      }
      this.previos.delete(registro);
      if (!Object.keys(nuevos).length) return;
      await this.registrar(
        tipo,
        'updated',
        registro,
        anteriores,
        nuevos,
        opciones as OpcionesHook,
      );
    });
    modelo.addHook('afterDestroy', NOMBRE_HOOK, async (instancia, opciones) => {
      await this.registrar(
        tipo,
        'deleted',
        instancia,
        valoresCompletos(instancia),
        {},
        opciones,
      );
    });
  }

  /** Nunca rompe la operación auditada: si la bitácora falla solo se avisa en el log. */
  private async registrar(
    tipo: string,
    evento: EventoAuditoria,
    instancia: Model,
    anteriores: Valores,
    nuevos: Valores,
    opciones: OpcionesHook,
  ): Promise<void> {
    try {
      const contexto = contextoActual();
      // La transacción solo sirve si es de la misma conexión que audits.
      const transaction =
        opciones?.transaction &&
        (opciones.transaction as unknown as { sequelize: unknown })
          .sequelize === this.auditModel.sequelize
          ? opciones.transaction
          : undefined;
      await this.auditModel.create(
        {
          userType: contexto?.usuarioId ? TIPO_USUARIO : null,
          userId: contexto?.usuarioId ?? null,
          event: evento,
          auditableType: tipo,
          auditableId: instancia.getDataValue('id') as number,
          oldValues: aJson(anteriores),
          newValues: aJson(nuevos),
          url: contexto?.url ?? null,
          ipAddress: contexto?.ip ?? null,
          userAgent: contexto?.userAgent ?? null,
        },
        { transaction },
      );
    } catch (error) {
      this.logger.error(
        `No se pudo registrar en audits (${tipo} ${evento}): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
