import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import {
  col,
  fn,
  literal,
  Model,
  ModelStatic,
  Op,
  WhereOptions,
} from 'sequelize';
import { ActivityLog } from '../database/models/activity-log.model';
import { Audit } from '../database/models/audit.model';
import { Declaracion } from '../database/models/declaracion.model';
import { EstatusDeclaracion } from '../database/models/estatus-declaracion.model';
import { MotivoNoObligado } from '../database/models/motivo-no-obligado.model';
import { ServidorPublico } from '../database/models/servidor-publico.model';
import { TipoDepartamento } from '../database/models/tipo-departamento.model';
import { TipoDependencia } from '../database/models/tipo-dependencia.model';
import { TipoDireccion } from '../database/models/tipo-direccion.model';
import { TipoMovimientoMcg } from '../database/models/tipo-movimiento-mcg.model';
import { User } from '../database/models/user.model';
import { ExcelService } from '../documentos/excel.service';
import { Catalogos, catalogosVacios, idsDeCatalogo } from './campos-auditoria';
import {
  FiltrosAuditoriaDto,
  ListarAuditoriaDto,
} from './dto/movimientos-usuarios.dto';
import { LugaresService } from './lugares.service';
import {
  ContextoMovimientos,
  MotivoAudit,
  MovimientoAuditoria,
  PersonaAudit,
  RegistroAudit,
  agruparRegistros,
  armarMovimiento,
  leerJson,
} from './movimientos-auditoria';
import {
  ACCIONES_FILTRO,
  TIPO_DECLARACION,
  TIPO_SERVIDOR,
  TIPO_USUARIO,
} from '../auditoria/tipos';

// Usuario técnico del sistema viejo: sus movimientos no se muestran.
const USUARIO_EXCLUIDO = 1;
// Tope de movimientos en el Excel, para no tumbar el servidor con una exportación gigante.
const MAX_FILAS_EXCEL = 20000;
const LOTE_EXCEL = 500;
// Servidores públicos que puede coincidir con un filtro (nombre muy corto).
const MAX_SERVIDORES_FILTRO = 500;

export interface FilaAuditoria extends MovimientoAuditoria {
  /** Nombre del lugar según el catálogo de IPs. */
  lugar: string;
}

const COLUMNAS_EXCEL = [
  { encabezado: 'Fecha', campo: 'fecha', ancho: 20 },
  { encabezado: 'Usuario', campo: 'usuario', ancho: 30 },
  { encabezado: 'Acción', campo: 'accion', ancho: 60 },
  { encabezado: 'Servidor público', campo: 'servidor', ancho: 40 },
  { encabezado: 'CURP', campo: 'curp', ancho: 22 },
  { encabezado: 'Cambios', campo: 'cambios', ancho: 70 },
  { encabezado: 'Lugar', campo: 'lugar', ancho: 18 },
  { encabezado: 'IP', campo: 'ip', ancho: 16 },
];

// Escapa los comodines de LIKE para que la búsqueda sea literal.
const escaparLike = (texto: string): string =>
  texto.replace(/[\\%_]/g, (c) => `\\${c}`);

const textoDe = (valor: unknown): string =>
  typeof valor === 'string' || typeof valor === 'number' ? String(valor) : '';

const palabrasDe = (texto: string | undefined): string[] =>
  (texto ?? '').split(/\s+/).filter(Boolean);

/** «18/11/2026 00:23:06» en hora de México (la misma que ve el usuario en pantalla). */
export function fechaHoraExcel(iso: string | null): string {
  if (!iso) return '';
  const f = new Date(iso);
  if (Number.isNaN(f.getTime())) return '';
  const partes = new Intl.DateTimeFormat('es-MX', {
    timeZone: 'America/Mexico_City',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(f);
  const p = (tipo: string) => partes.find((x) => x.type === tipo)?.value ?? '';
  const hora = p('hour') === '24' ? '00' : p('hour');
  return `${p('day')}/${p('month')}/${p('year')} ${hora}:${p('minute')}:${p('second')}`;
}

/** Lista de cambios como texto, un renglón por campo: «Cargo: A → B». */
export function textoCambios(movimiento: MovimientoAuditoria): string {
  return movimiento.cambios
    .map((c) => {
      if (c.antes !== null && c.despues !== null) {
        return `${c.campo}: ${c.antes} → ${c.despues}`;
      }
      return `${c.campo}: ${c.despues ?? c.antes ?? ''}`;
    })
    .join('\n');
}

@Injectable()
export class MovimientosUsuariosService {
  constructor(
    @InjectModel(Audit) private readonly auditModel: typeof Audit,
    @InjectModel(User) private readonly userModel: typeof User,
    @InjectModel(ServidorPublico)
    private readonly servidorModel: typeof ServidorPublico,
    @InjectModel(ActivityLog)
    private readonly activityLogModel: typeof ActivityLog,
    @InjectModel(TipoDependencia)
    private readonly dependenciaModel: typeof TipoDependencia,
    @InjectModel(TipoDireccion)
    private readonly direccionModel: typeof TipoDireccion,
    @InjectModel(TipoDepartamento)
    private readonly departamentoModel: typeof TipoDepartamento,
    @InjectModel(TipoMovimientoMcg)
    private readonly tipoMovimientoModel: typeof TipoMovimientoMcg,
    @InjectModel(Declaracion, 'declaranet')
    private readonly declaracionModel: typeof Declaracion,
    @InjectModel(EstatusDeclaracion, 'declaranet')
    private readonly estatusModel: typeof EstatusDeclaracion,
    @InjectModel(MotivoNoObligado, 'declaranet')
    private readonly motivoModel: typeof MotivoNoObligado,
    private readonly lugares: LugaresService,
    private readonly excelService: ExcelService,
  ) {}

  async listar(dto: ListarAuditoriaDto) {
    const where = await this.condiciones(dto);
    const [total, grupos] = await Promise.all([
      this.contarGrupos(where),
      this.paginaDeGrupos(where, dto.inicio ?? 0, dto.limite ?? 10),
    ]);
    const filas = await this.armar(grupos.flat());
    return { total, filas };
  }

  /** Excel con todo lo que cumple los filtros (hasta MAX_FILAS_EXCEL movimientos). */
  async excel(dto: FiltrosAuditoriaDto): Promise<Buffer> {
    const where = await this.condiciones(dto);
    const grupos = await this.paginaDeGrupos(where, 0, MAX_FILAS_EXCEL);
    const filas: FilaAuditoria[] = [];
    for (let i = 0; i < grupos.length; i += LOTE_EXCEL) {
      filas.push(...(await this.armar(grupos.slice(i, i + LOTE_EXCEL).flat())));
    }
    return this.excelService.generar(
      'Movimientos',
      COLUMNAS_EXCEL,
      filas.map((f) => ({
        fecha: fechaHoraExcel(f.fecha),
        usuario: f.usuario,
        accion: f.frase,
        servidor: f.sujeto?.nombre ?? '',
        curp: f.sujeto?.curp ?? '',
        cambios: textoCambios(f),
        lugar: f.lugar,
        ip: f.ip ?? '',
      })),
    );
  }

  /** Condición SQL de todos los filtros. */
  private async condiciones(dto: FiltrosAuditoriaDto): Promise<WhereOptions> {
    const condiciones: WhereOptions[] = [
      {
        userId: {
          [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: USUARIO_EXCLUIDO }],
        },
      },
    ];

    if (dto.desde) {
      condiciones.push({ createdAt: { [Op.gte]: `${dto.desde} 00:00:00` } });
    }
    if (dto.hasta) {
      condiciones.push({ createdAt: { [Op.lte]: `${dto.hasta} 23:59:59` } });
    }
    if (dto.accion) {
      condiciones.push({ event: [...ACCIONES_FILTRO[dto.accion]] });
    }
    if (dto.usuarioId) condiciones.push({ userId: dto.usuarioId });

    const servidor = await this.condicionServidor(dto.servidor);
    if (servidor) condiciones.push(servidor);

    // Cada palabra debe aparecer en algún campo (no necesariamente el mismo).
    for (const palabra of palabrasDe(dto.buscar)) {
      const like = { [Op.like]: `%${escaparLike(palabra)}%` };
      const usuarios = await this.usuariosConNombre(palabra);
      const alternativas: WhereOptions[] = [
        { oldValues: like },
        { newValues: like },
      ];
      if (usuarios.length) alternativas.push({ userId: usuarios });
      if (/^\d+$/.test(palabra)) {
        alternativas.push({ auditableId: Number(palabra) });
      }
      condiciones.push({ [Op.or]: alternativas });
    }

    return { [Op.and]: condiciones };
  }

  /** Ids de usuario cuyo servidor público tiene la palabra en su nombre. */
  private async usuariosConNombre(palabra: string): Promise<number[]> {
    const like = { [Op.like]: `%${escaparLike(palabra)}%` };
    const servidores = await this.servidorModel.findAll({
      attributes: ['id'],
      where: {
        [Op.or]: [
          { nombre: like },
          { primerApellido: like },
          { segundoApellido: like },
        ],
      },
      paranoid: false,
      limit: MAX_SERVIDORES_FILTRO,
    });
    if (!servidores.length) return [];
    const usuarios = await this.userModel.findAll({
      attributes: ['id'],
      where: { servidorPublicoId: servidores.map((s) => s.id) },
    });
    return usuarios.map((u) => u.id);
  }

  /**
   * Movimientos que afectan a un servidor público (por nombre o CURP): los de su
   * registro, los de sus declaraciones y los de su usuario del sistema.
   */
  private async condicionServidor(
    texto: string | undefined,
  ): Promise<WhereOptions | null> {
    const palabras = palabrasDe(texto);
    if (!palabras.length) return null;

    const servidores = await this.servidorModel.findAll({
      attributes: ['id'],
      where: {
        [Op.and]: palabras.map((palabra) => {
          const like = { [Op.like]: `%${escaparLike(palabra)}%` };
          return {
            [Op.or]: [
              { nombre: like },
              { primerApellido: like },
              { segundoApellido: like },
              { curp: like },
            ],
          };
        }),
      },
      paranoid: false,
      limit: MAX_SERVIDORES_FILTRO,
    });
    const ids = servidores.map((s) => s.id);
    // Sin coincidencias: ningún movimiento.
    if (!ids.length) return { id: 0 };

    const [declaraciones, usuarios] = await Promise.all([
      this.declaracionModel.findAll({
        attributes: ['id'],
        where: { servidorPublicoId: ids },
        paranoid: false,
      }),
      this.userModel.findAll({
        attributes: ['id'],
        where: { servidorPublicoId: ids },
      }),
    ]);
    return {
      [Op.or]: [
        { auditableType: TIPO_SERVIDOR, auditableId: ids },
        {
          auditableType: TIPO_DECLARACION,
          auditableId: declaraciones.map((d) => d.id),
        },
        {
          auditableType: TIPO_USUARIO,
          auditableId: usuarios.map((u) => u.id),
        },
      ],
    };
  }

  private async contarGrupos(where: WhereOptions): Promise<number> {
    const fila = (await this.auditModel.findOne({
      attributes: [
        [
          fn(
            'COUNT',
            literal(
              "DISTINCT CONCAT_WS('|', user_id, auditable_type, auditable_id, event, created_at)",
            ),
          ),
          'total',
        ],
      ],
      where,
      raw: true,
    })) as unknown as { total: number | string } | null;
    return Number(fila?.total ?? 0);
  }

  /** Ids de los registros de cada movimiento de la página (un arreglo por movimiento). */
  private async paginaDeGrupos(
    where: WhereOptions,
    inicio: number,
    limite: number,
  ): Promise<number[][]> {
    const filas = (await this.auditModel.findAll({
      attributes: [[fn('GROUP_CONCAT', col('id')), 'ids']],
      where,
      group: [
        'user_id',
        'auditable_type',
        'auditable_id',
        'event',
        'created_at',
      ],
      order: [
        [col('created_at'), 'DESC'],
        [fn('MAX', col('id')), 'DESC'],
      ],
      offset: inicio,
      limit: limite,
      raw: true,
    })) as unknown as { ids: string }[];
    return filas.map((f) => String(f.ids).split(',').map(Number));
  }

  /** Movimientos legibles de los registros indicados, del más reciente al más antiguo. */
  private async armar(ids: number[]): Promise<FilaAuditoria[]> {
    if (!ids.length) return [];
    const modelos = await this.auditModel.findAll({ where: { id: ids } });
    const registros: RegistroAudit[] = modelos.map((a) => ({
      id: a.id,
      userId: a.userId,
      event: a.event,
      auditableType: a.auditableType,
      auditableId: a.auditableId,
      oldValues: a.oldValues,
      newValues: a.newValues,
      ipAddress: a.ipAddress,
      createdAt: a.createdAt as Date,
    }));
    const grupos = agruparRegistros(registros);
    const ctx = await this.contexto(registros);
    const filas: FilaAuditoria[] = [];
    for (const grupo of grupos) {
      const movimiento = armarMovimiento(grupo, ctx);
      filas.push({
        ...movimiento,
        lugar: await this.lugares.resolver(movimiento.ip),
      });
    }
    return filas;
  }

  /** Personas, declaraciones, catálogos y motivos que necesitan los movimientos. */
  private async contexto(
    registros: RegistroAudit[],
  ): Promise<ContextoMovimientos> {
    const idsDe = (tipo: string) => [
      ...new Set(
        registros
          .filter((r) => r.auditableType === tipo)
          .map((r) => r.auditableId),
      ),
    ];
    const actoresIds = registros
      .map((r) => r.userId)
      .filter((id): id is number => id !== null);
    const usuariosIds = [...new Set([...actoresIds, ...idsDe(TIPO_USUARIO)])];

    const declaracionesIds = idsDe(TIPO_DECLARACION);
    const [usuarios, declaraciones]: [User[], Declaracion[]] =
      await Promise.all([
        usuariosIds.length
          ? this.userModel.findAll({
              where: { id: usuariosIds },
              include: [{ model: ServidorPublico, paranoid: false }],
            })
          : Promise.resolve([]),
        declaracionesIds.length
          ? this.declaracionModel.findAll({
              attributes: ['id', 'servidorPublicoId', 'tipoMovimientoId'],
              where: { id: declaracionesIds },
              paranoid: false,
            })
          : Promise.resolve([]),
      ]);

    const actores = new Map<number, PersonaAudit>();
    const servidorDeUsuario = new Map<number, number | null>();
    for (const u of usuarios) {
      actores.set(u.id, {
        nombre: u.servidor?.nombre ?? u.name ?? '',
        primerApellido: u.servidor?.primerApellido ?? '',
      });
      servidorDeUsuario.set(u.id, u.servidorPublicoId ?? null);
    }
    const mapaDeclaraciones = new Map(
      declaraciones.map(
        (d): [number, { servidorId: number; tipoMovimientoId: number }] => [
          d.id,
          {
            servidorId: d.servidorPublicoId,
            tipoMovimientoId: d.tipoMovimientoId,
          },
        ],
      ),
    );

    const servidoresIds = [
      ...new Set([
        ...idsDe(TIPO_SERVIDOR),
        ...declaraciones.map((d) => d.servidorPublicoId),
        ...[...servidorDeUsuario.values()].filter(
          (id): id is number => id !== null,
        ),
      ]),
    ];
    const servidores = servidoresIds.length
      ? await this.servidorModel.findAll({
          where: { id: servidoresIds },
          paranoid: false,
        })
      : [];

    const valores = registros.flatMap((r) => [
      leerJson(r.oldValues),
      leerJson(r.newValues),
    ]);
    const catalogos = await this.catalogos(
      valores,
      declaraciones.map((d) => d.tipoMovimientoId),
    );

    return {
      actores,
      servidores: new Map(
        servidores.map((s) => [
          s.id,
          {
            id: s.id,
            nombre: s.nombre,
            primerApellido: s.primerApellido,
            segundoApellido: s.segundoApellido,
            curp: s.curp,
          },
        ]),
      ),
      declaraciones: mapaDeclaraciones,
      servidorDeUsuario,
      catalogos,
      motivos: await this.motivos(registros),
    };
  }

  private async catalogos(
    valores: Record<string, unknown>[],
    tiposMovimiento: number[],
  ): Promise<Catalogos> {
    const ids = idsDeCatalogo(valores);
    ids.tipoMovimiento = [
      ...new Set([...ids.tipoMovimiento, ...tiposMovimiento]),
    ];
    const catalogos = catalogosVacios();
    const [dep, dir, dpto, mov, est, mot] = await Promise.all([
      this.nombres(this.dependenciaModel, ids.dependencia, 'nombre'),
      this.nombres(this.direccionModel, ids.direccion, 'nombre'),
      this.nombres(this.departamentoModel, ids.departamento, 'nombre'),
      this.nombres(this.tipoMovimientoModel, ids.tipoMovimiento, 'valor'),
      this.nombres(this.estatusModel, ids.estatus, 'estatus'),
      this.nombres(this.motivoModel, ids.motivo, 'causa'),
    ]);
    catalogos.dependencia = dep;
    catalogos.direccion = dir;
    catalogos.departamento = dpto;
    catalogos.tipoMovimiento = mov;
    catalogos.estatus = est;
    catalogos.motivo = mot;
    return catalogos;
  }

  private async nombres(
    modelo: ModelStatic<Model>,
    ids: number[],
    atributo: string,
  ): Promise<Map<number, string>> {
    if (!ids.length) return new Map();
    const filas = await modelo.findAll({
      where: { id: ids },
      paranoid: false,
    });
    return new Map(
      filas.map((f): [number, string] => [
        Number(f.get('id')),
        textoDe(f.get(atributo)),
      ]),
    );
  }

  /** Motivos que el usuario escribió al editar (activity_log), para mostrarlos junto al cambio. */
  private async motivos(registros: RegistroAudit[]): Promise<MotivoAudit[]> {
    const editados = registros.filter(
      (r) => r.event === 'updated' || r.event === 'deleted',
    );
    if (!editados.length) return [];
    const tiempos = editados
      .map((r) => (r.createdAt ? new Date(r.createdAt).getTime() : NaN))
      .filter((t) => !Number.isNaN(t));
    if (!tiempos.length) return [];
    const filas = await this.activityLogModel.findAll({
      where: {
        subjectType: [TIPO_SERVIDOR, TIPO_DECLARACION],
        subjectId: [...new Set(editados.map((r) => r.auditableId))],
        causerId: [
          ...new Set(
            editados
              .map((r) => r.userId)
              .filter((u): u is number => u !== null),
          ),
        ],
        createdAt: {
          [Op.between]: [
            new Date(Math.min(...tiempos) - 5000),
            new Date(Math.max(...tiempos) + 5000),
          ],
        },
      },
    });
    const motivos: MotivoAudit[] = [];
    for (const f of filas) {
      const motivo = (leerJson(f.properties) as { motivo?: unknown }).motivo;
      if (
        typeof motivo !== 'string' ||
        !motivo.trim() ||
        f.subjectType === null ||
        f.subjectId === null ||
        f.causerId === null
      ) {
        continue;
      }
      motivos.push({
        tipo: f.subjectType,
        sujetoId: f.subjectId,
        usuarioId: f.causerId,
        tiempo: new Date(f.createdAt as Date).getTime(),
        motivo: motivo.trim(),
      });
    }
    return motivos;
  }

  /** Usuarios con movimientos en la bitácora, para el filtro por usuario. */
  async usuarios(): Promise<{ id: number; nombre: string }[]> {
    const ids = await this.auditModel.findAll({
      attributes: ['userId'],
      where: {
        userId: {
          [Op.and]: [{ [Op.ne]: null }, { [Op.ne]: USUARIO_EXCLUIDO }],
        },
      },
      group: ['userId'],
      raw: true,
    });
    const usuarios = await this.userModel.findAll({
      where: {
        id: ids.map((a) => a.userId).filter((id): id is number => id !== null),
      },
      include: [{ model: ServidorPublico, as: 'servidor', paranoid: false }],
    });
    return usuarios
      .map((u) => ({
        id: u.id,
        nombre:
          [u.servidor?.nombre, u.servidor?.primerApellido]
            .filter(Boolean)
            .join(' ') || u.name,
      }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }
}
