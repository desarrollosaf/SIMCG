import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { col, fn, literal, Op, where } from 'sequelize';
import { Declaracion } from '../database/models/declaracion.model';
import {
  EnvioCorreo,
  TIPO_CORREO_PREVENTIVO,
  TIPO_CORREO_REMISION,
} from '../database/models/envio-correo.model';
import {
  Folio,
  TIPO_OFICIO_OMISO,
  TIPO_OFICIO_PREVENTIVO,
} from '../database/models/folio.model';
import { ServidorPublico } from '../database/models/servidor-publico.model';
import { User } from '../database/models/user.model';
import { cargarIdsPrueba } from '../common/servidores-prueba';
import { TIPOS_MOVIMIENTO_REPORTE } from '../reportes/dto/reportes.dto';
import {
  ConteoOficios,
  Estadisticas,
  GrupoDeclaraciones,
  armarEstadisticas,
} from './estadisticas';

// Valor guardado en folios.foliosable_type para los servidores públicos.
const FOLIOSABLE_SERVIDOR = 'App\\ServidorPublico';

interface FilaGrupo {
  tipoMovimientoId: number | string;
  obligado: number | boolean;
  conEnvio: number | string;
  total: number | string;
}

interface FilaConteo {
  tipo: number | string;
  total: number | string;
}

@Injectable()
export class EstadisticasService {
  constructor(
    @InjectModel(ServidorPublico)
    private readonly servidorModel: typeof ServidorPublico,
    @InjectModel(EnvioCorreo)
    private readonly envioCorreoModel: typeof EnvioCorreo,
    @InjectModel(Folio) private readonly folioModel: typeof Folio,
    @InjectModel(User) private readonly userModel: typeof User,
    @InjectModel(Declaracion, 'declaranet')
    private readonly declaracionModel: typeof Declaracion,
  ) {}

  /** Gráficas de servidores públicos por movimiento y de oficios por rango de fechas. */
  async generar(fechaInicio: string, fechaFin: string): Promise<Estadisticas> {
    // Los servidores públicos de prueba no cuentan en ninguna gráfica.
    const prueba = [...(await cargarIdsPrueba(this.userModel))];
    const [grupos, oficios] = await Promise.all([
      this.gruposDeclaraciones(fechaInicio, fechaFin, prueba),
      this.oficios(fechaInicio, fechaFin, prueba),
    ]);
    return armarEstadisticas(grupos, oficios, fechaInicio, fechaFin);
  }

  /**
   * Declaraciones del rango (por fecha de declaración, sin intereses) de
   * servidores que existen en el padrón, agrupadas en la base.
   */
  private async gruposDeclaraciones(
    fechaInicio: string,
    fechaFin: string,
    prueba: number[],
  ): Promise<GrupoDeclaraciones[]> {
    const excluidos = new Set(prueba);
    const todos = await this.servidorModel.findAll({
      attributes: ['id'],
      raw: true,
    });
    const servidores = todos.filter((s) => !excluidos.has(Number(s.id)));
    if (servidores.length === 0) return [];

    const filas = (await this.declaracionModel.findAll({
      attributes: [
        'tipoMovimientoId',
        'obligado',
        // Alias distinto de la columna «enviado» que ya existe en declaraciones:
        // con ese nombre el GROUP BY agrupaba por la columna y no por la fecha de envío.
        [literal('fecha_envio IS NOT NULL'), 'conEnvio'],
        [fn('COUNT', col('id')), 'total'],
      ],
      where: {
        servidorPublicoId: servidores.map((s) => Number(s.id)),
        tipoMovimientoId: TIPOS_MOVIMIENTO_REPORTE,
        fechaDeclaracion: { [Op.between]: [fechaInicio, fechaFin] },
      },
      // MySQL permite agrupar por el alias de una expresión del SELECT.
      group: ['tipo_movimiento_id', 'obligado', 'conEnvio'],
      raw: true,
    })) as unknown as FilaGrupo[];

    return filas.map((f) => ({
      tipoMovimientoId: Number(f.tipoMovimientoId),
      obligado: Number(f.obligado) !== 0,
      enviado: Number(f.conEnvio) === 1,
      total: Number(f.total),
    }));
  }

  /**
   * Oficios preventivos y omisos creados en el rango. Suma los folios del
   * sistema viejo (tipos 2 y 3, ya sin altas) y los oficios que genera SIMCG
   * (envio_correos: 1 = preventivo, 2 = remisión por omisión).
   */
  private async oficios(
    fechaInicio: string,
    fechaFin: string,
    prueba: number[],
  ): Promise<ConteoOficios> {
    const folios = (await this.folioModel.findAll({
      attributes: [
        ['tipo_oficio_id', 'tipo'],
        [fn('COUNT', col('id')), 'total'],
      ],
      where: {
        tipoOficioId: [TIPO_OFICIO_PREVENTIVO, TIPO_OFICIO_OMISO],
        // Por día (DATE): un folio del último día del rango sí cuenta.
        [Op.and]: [
          where(fn('DATE', col('created_at')), {
            [Op.between]: [fechaInicio, fechaFin],
          }),
          // foliosable_id solo es de servidor público con ese tipo; otros tipos usan otras tablas.
          ...(prueba.length > 0
            ? [
                {
                  [Op.or]: [
                    { foliosableType: { [Op.ne]: FOLIOSABLE_SERVIDOR } },
                    { foliosableId: { [Op.notIn]: prueba } },
                  ],
                },
              ]
            : []),
        ],
      },
      group: ['tipo_oficio_id'],
      raw: true,
    })) as unknown as FilaConteo[];

    const correos = (await this.envioCorreoModel.findAll({
      attributes: [
        ['tipo_correo', 'tipo'],
        [fn('COUNT', col('id')), 'total'],
      ],
      where: {
        tipoCorreo: [TIPO_CORREO_PREVENTIVO, TIPO_CORREO_REMISION],
        totalOficiosGenerados: { [Op.gt]: 0 },
        fechaEnvio: { [Op.between]: [fechaInicio, fechaFin] },
        ...(prueba.length > 0
          ? { servidorPublicoId: { [Op.notIn]: prueba } }
          : {}),
      },
      group: ['tipo_correo'],
      raw: true,
    })) as unknown as FilaConteo[];

    const cuenta = (filas: FilaConteo[], tipo: number): number =>
      Number(filas.find((f) => Number(f.tipo) === tipo)?.total ?? 0);

    return {
      preventivo:
        cuenta(folios, TIPO_OFICIO_PREVENTIVO) +
        cuenta(correos, TIPO_CORREO_PREVENTIVO),
      omiso:
        cuenta(folios, TIPO_OFICIO_OMISO) +
        cuenta(correos, TIPO_CORREO_REMISION),
    };
  }
}
