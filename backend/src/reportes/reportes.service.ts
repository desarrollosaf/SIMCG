import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, WhereOptions } from 'sequelize';
import { Declaracion } from '../database/models/declaracion.model';
import {
  EnvioCorreo,
  TIPO_CORREO_PREVENTIVO,
  TIPO_CORREO_REMISION,
} from '../database/models/envio-correo.model';
import { ServidorPublico } from '../database/models/servidor-publico.model';
import { TipoDepartamento } from '../database/models/tipo-departamento.model';
import { TipoDependencia } from '../database/models/tipo-dependencia.model';
import { TipoDireccion } from '../database/models/tipo-direccion.model';
import {
  TIPO_MOV_INTERESES,
  TipoMovimientoMcg,
} from '../database/models/tipo-movimiento-mcg.model';
import { ColumnaExcel, ExcelService } from '../documentos/excel.service';
import { User } from '../database/models/user.model';
import { hoyMexico } from '../servidores/movimientos.reglas';
import {
  TIPOS_MOVIMIENTO_REPORTE,
  TipoReporteCorreo,
} from './dto/reportes.dto';
import { contarPorDependencia } from './dependencias';
import { columnasGeneral, filaGeneral, ordenarPorNombre } from './general';
import { estatusGeneral, estatusOmisos, estatusPreventivo } from './plazos';

export interface ParametrosGeneral {
  /** null = todas las dependencias. */
  dependenciaId: number | null;
  fechaInicio: string;
  fechaFin: string;
  tipoMovimientoId: number;
  enviados: boolean;
}

export interface ParametrosDependencias {
  /** null = todas las dependencias. */
  dependenciaId: number | null;
  fechaInicio: string;
  fechaFin: string;
  /** null = los cuatro movimientos (1 a 4). */
  tipoMovimientoId: number | null;
}

export interface FilaDependencia {
  dependenciaId: number;
  dependencia: string;
  tipoMovimientoId: number;
  movimiento: string;
  /** Enviado + sin envío. */
  total: number;
  fechaInicio: string;
  fechaFin: string;
  enviado: number;
  sinEnvio: number;
}

export interface ReporteDependencias {
  filas: FilaDependencia[];
  total: number;
  totalEnviados: number;
  totalSinEnvio: number;
}

/** Una fila de «Consulta de Aclaraciones» (PDFController::getAclaraciones). */
export interface FilaAclaracion {
  /** Id de la declaración (para abrir su PDF). */
  id: number;
  servidorId: number;
  nombre: string;
  primerApellido: string;
  segundoApellido: string | null;
  curp: string | null;
  cargo: string;
  dependencia: string;
  /** null = sin dirección registrada (el viejo mostraba SIN REGISTRO). */
  direccion: string | null;
  tipoMovimiento: string;
}

export type ParametrosNoObligados = Omit<ParametrosGeneral, 'enviados'>;

export interface FilaReporte {
  /** Id de la declaración. */
  id: number;
  servidorId: number;
  nombre: string;
  primerApellido: string;
  segundoApellido: string | null;
  curp: string | null;
  cargo: string;
  dependencia: string;
  direccion: string;
  departamento: string;
  tipoMovimientoId: number;
  tipoMovimiento: string;
  fechaDeclaracion: string;
  fechaEnvio: string | null;
  estatus: string;
}

const COLUMNAS_COMUNES_INICIO: ColumnaExcel[] = [
  { encabezado: 'NOMBRE', campo: 'nombre', ancho: 22 },
  { encabezado: 'APELLIDO PATERNO', campo: 'primerApellido', ancho: 20 },
  { encabezado: 'APELLIDO MATERNO', campo: 'segundoApellido', ancho: 20 },
  { encabezado: 'CURP', campo: 'curp', ancho: 22 },
  { encabezado: 'CARGO', campo: 'cargo', ancho: 30 },
  { encabezado: 'DEPENDENCIA', campo: 'dependencia', ancho: 36 },
  { encabezado: 'DIRECCION', campo: 'direccion', ancho: 36 },
  { encabezado: 'DEPARTAMENTO', campo: 'departamento', ancho: 36 },
  { encabezado: 'NIVEL CARGO', campo: 'nivelCargo', ancho: 12 },
  { encabezado: 'T. DE MOVIMIENTO', campo: 'tipoMovimiento', ancho: 22 },
  { encabezado: 'F. DE MOVIMIENTO', campo: 'fechaDeclaracion', ancho: 16 },
  { encabezado: 'ENVÍO', campo: 'envio', ancho: 24 },
  { encabezado: 'ESTADO DEL SP', campo: 'estadoSp', ancho: 16 },
];

const COLUMNAS_SOLO_PREVENTIVO: ColumnaExcel[] = [
  { encabezado: 'CORREO ENVIADO', campo: 'correoEnviado', ancho: 16 },
  { encabezado: 'TIPO DE CORREO', campo: 'tipoCorreo', ancho: 16 },
];

const COLUMNAS_COMUNES_FIN: ColumnaExcel[] = [
  { encabezado: 'OFICIOS GENERADOS', campo: 'oficiosGenerados', ancho: 18 },
  { encabezado: 'NO. OFICIO', campo: 'noOficio', ancho: 20 },
  { encabezado: 'FECHA DE ELABORACION', campo: 'fechaElaboracion', ancho: 22 },
];

/** Columnas del Excel de correos (correopreventivo.blade.php), en orden. */
export function columnasCorreo(tipo: TipoReporteCorreo): ColumnaExcel[] {
  return [
    ...COLUMNAS_COMUNES_INICIO,
    ...(tipo === 'PREVENTIVO' ? COLUMNAS_SOLO_PREVENTIVO : []),
    ...COLUMNAS_COMUNES_FIN,
  ];
}

const mayusculas = (valor: string | null | undefined): string =>
  (valor ?? '').toUpperCase();

@Injectable()
export class ReportesService {
  constructor(
    @InjectModel(ServidorPublico)
    private readonly servidorModel: typeof ServidorPublico,
    @InjectModel(TipoMovimientoMcg)
    private readonly tipoMovimientoModel: typeof TipoMovimientoMcg,
    @InjectModel(EnvioCorreo)
    private readonly envioCorreoModel: typeof EnvioCorreo,
    @InjectModel(Declaracion, 'declaranet')
    private readonly declaracionModel: typeof Declaracion,
    private readonly excel: ExcelService,
  ) {}

  /** Omisos y envíos extemporáneos con fecha de declaración en el rango (SelectOmisos). */
  async omisos(fechaInicio: string, fechaFin: string): Promise<FilaReporte[]> {
    const declaraciones = await this.declaracionModel.findAll({
      where: {
        obligado: { [Op.ne]: false },
        tipoMovimientoId: { [Op.ne]: TIPO_MOV_INTERESES },
        fechaDeclaracion: { [Op.between]: [fechaInicio, fechaFin] },
      },
      order: [['id', 'ASC']],
    });
    const hoy = hoyMexico();
    return this.filas(declaraciones, (d) =>
      estatusOmisos({
        tipoMovimientoId: Number(d.tipoMovimientoId),
        fechaDeclaracion: d.fechaDeclaracion,
        fechaEnvio: d.fechaEnvio,
        hoy,
      }),
    );
  }

  /** Declaraciones sin enviar y todavía dentro del plazo (SelectPreventivo). */
  async preventivos(): Promise<FilaReporte[]> {
    const declaraciones = await this.declaracionModel.findAll({
      where: {
        obligado: { [Op.ne]: false },
        tipoMovimientoId: { [Op.ne]: TIPO_MOV_INTERESES },
        // Solo las no enviadas pueden estar «EN TIEMPO»: recorta la consulta.
        fechaEnvio: null,
      },
      order: [['id', 'ASC']],
    });
    const hoy = hoyMexico();
    return this.filas(declaraciones, (d) =>
      estatusPreventivo({
        tipoMovimientoId: Number(d.tipoMovimientoId),
        fechaDeclaracion: d.fechaDeclaracion,
        fechaEnvio: d.fechaEnvio,
        hoy,
      }),
    );
  }

  /**
   * Padrón de servidores públicos (PDFController::buildDeclPadron): todas las
   * declaraciones obligadas, sin las de intereses (tipo 5), con su estatus
   * calculado (OMISO, EN TIEMPO, ENVIO EXTEMPORANEO o ENVIO EN TIEMPO).
   * Una sola consulta de declaraciones, una de servidores y una de tipos: sin N+1.
   */
  async padron(): Promise<FilaReporte[]> {
    const declaraciones = await this.declaracionModel.findAll({
      // Solo lo que usa filas(): con ~20 mil declaraciones se nota en memoria.
      attributes: [
        'id',
        'servidorPublicoId',
        'tipoMovimientoId',
        'fechaDeclaracion',
        'fechaEnvio',
      ],
      where: {
        obligado: { [Op.ne]: false },
        tipoMovimientoId: { [Op.ne]: TIPO_MOV_INTERESES },
      },
      order: [['id', 'ASC']],
    });
    const hoy = hoyMexico();
    return this.filas(declaraciones, (d) =>
      estatusGeneral({
        tipoMovimientoId: Number(d.tipoMovimientoId),
        fechaDeclaracion: d.fechaDeclaracion,
        fechaEnvio: d.fechaEnvio,
        hoy,
      }),
    );
  }

  /**
   * Consulta de aclaraciones (PDFController::getAclaraciones): declaraciones
   * con aclaración enviada por el servidor, obligadas y sin las de intereses.
   * Reusa filas(): una consulta de declaraciones, una de servidores y una de tipos.
   */
  async aclaraciones(): Promise<FilaAclaracion[]> {
    const declaraciones = await this.declaracionModel.findAll({
      attributes: [
        'id',
        'servidorPublicoId',
        'tipoMovimientoId',
        'fechaDeclaracion',
        'fechaEnvio',
      ],
      where: {
        fechaEnvioAclaracion: { [Op.ne]: null },
        obligado: { [Op.ne]: false },
        tipoMovimientoId: { [Op.ne]: TIPO_MOV_INTERESES },
      },
      order: [['id', 'ASC']],
    });
    // Los servidores dados de baja no salen (el viejo pintaba una fila vacía y la contaba).
    const filas = await this.filas(declaraciones, () => 'ACLARACION');
    return filas.map((f) => ({
      id: f.id,
      servidorId: f.servidorId,
      nombre: f.nombre,
      primerApellido: f.primerApellido,
      segundoApellido: f.segundoApellido,
      curp: f.curp,
      cargo: f.cargo,
      dependencia: f.dependencia,
      direccion: f.direccion || null,
      departamento: f.departamento || null,
      tipoMovimiento: f.tipoMovimiento,
    }));
  }

  /**
   * Situación de dependencias (PDFController::ReporteDependencia): por
   * dependencia y movimiento, servidores con envío y declaraciones sin envío.
   * Tres consultas en total (servidores, declaraciones, tipos), sin N+1.
   */
  async dependencias(p: ParametrosDependencias): Promise<ReporteDependencias> {
    const movimientoIds =
      p.tipoMovimientoId === null
        ? TIPOS_MOVIMIENTO_REPORTE
        : [p.tipoMovimientoId];

    const servidores = await this.servidorModel.findAll({
      attributes: ['id', 'tipoDependenciaId'],
      where:
        p.dependenciaId === null ? {} : { tipoDependenciaId: p.dependenciaId },
      include: [
        {
          model: TipoDependencia,
          attributes: ['id', 'nombre'],
          paranoid: false,
        },
      ],
    });
    const dependenciaDe = new Map(
      servidores.map((s) => [Number(s.id), Number(s.tipoDependenciaId)]),
    );
    const nombreDependencia = new Map<number, string>();
    for (const s of servidores) {
      nombreDependencia.set(
        Number(s.tipoDependenciaId),
        s.dependencia?.nombre ?? '',
      );
    }

    const declaraciones =
      servidores.length === 0
        ? []
        : await this.declaracionModel.findAll({
            attributes: [
              'id',
              'servidorPublicoId',
              'tipoMovimientoId',
              'fechaDeclaracion',
              'fechaEnvio',
            ],
            where: {
              servidorPublicoId: [...dependenciaDe.keys()],
              tipoMovimientoId: movimientoIds,
              obligado: { [Op.ne]: false },
              // Enviadas: fecha de envío en el rango. Sin enviar: no tienen fecha
              // de envío, así que cuenta su fecha de declaración (igual que general).
              [Op.or]: [
                { fechaEnvio: { [Op.between]: [p.fechaInicio, p.fechaFin] } },
                {
                  fechaEnvio: null,
                  fechaDeclaracion: {
                    [Op.between]: [p.fechaInicio, p.fechaFin],
                  },
                },
              ],
            },
            order: [['id', 'ASC']],
          });

    const conteos = contarPorDependencia(
      dependenciaDe,
      declaraciones.map((d) => ({
        id: Number(d.id),
        servidorPublicoId: Number(d.servidorPublicoId),
        tipoMovimientoId: Number(d.tipoMovimientoId),
        fechaDeclaracion: d.fechaDeclaracion,
        fechaEnvio: d.fechaEnvio,
      })),
      p.fechaInicio,
      p.fechaFin,
    );

    const tipos = await this.tipoMovimientoModel.findAll({ paranoid: false });
    const valorTipo = new Map(tipos.map((t) => [Number(t.id), t.valor]));

    // Solo dependencias con servidores; ordenadas por nombre y luego por movimiento.
    const dependencias = [...nombreDependencia].sort(([, a], [, b]) =>
      a.localeCompare(b, 'es'),
    );
    const filas: FilaDependencia[] = [];
    for (const [dependenciaId, dependencia] of dependencias) {
      for (const tipoMovimientoId of movimientoIds) {
        const c = conteos.get(`${dependenciaId}:${tipoMovimientoId}`);
        const enviado = c?.enviado ?? 0;
        const sinEnvio = c?.sinEnvio ?? 0;
        filas.push({
          dependenciaId,
          dependencia: mayusculas(dependencia),
          tipoMovimientoId,
          movimiento: valorTipo.get(tipoMovimientoId) ?? '',
          total: enviado + sinEnvio,
          fechaInicio: p.fechaInicio,
          fechaFin: p.fechaFin,
          enviado,
          sinEnvio,
        });
      }
    }
    const suma = (campo: 'total' | 'enviado' | 'sinEnvio') =>
      filas.reduce((acc, f) => acc + f[campo], 0);
    return {
      filas,
      total: suma('total'),
      totalEnviados: suma('enviado'),
      totalSinEnvio: suma('sinEnvio'),
    };
  }

  /** Excel de los oficios/correos registrados en envio_correos (ReporteCorreo). */
  async excelCorreos(
    tipo: TipoReporteCorreo,
    fechaInicio: string,
    fechaFin: string,
  ): Promise<Buffer> {
    const correos = await this.envioCorreoModel.findAll({
      where: {
        tipoCorreo:
          tipo === 'PREVENTIVO' ? TIPO_CORREO_PREVENTIVO : TIPO_CORREO_REMISION,
        fechaEnvio: { [Op.between]: [fechaInicio, fechaFin] },
      },
      order: [['id', 'ASC']],
    });
    const [servidores, declaraciones, tipos] = await Promise.all([
      this.servidoresPorId(correos.map((c) => c.servidorPublicoId)),
      this.declaracionModel.findAll({
        where: { id: [...new Set(correos.map((c) => c.declaracionId))] },
      }),
      this.tipoMovimientoModel.findAll({ paranoid: false }),
    ]);
    const declaracionPorId = new Map(declaraciones.map((d) => [d.id, d]));
    const valorTipo = new Map(tipos.map((t) => [Number(t.id), t.valor]));

    const filas: Record<string, unknown>[] = [];
    for (const correo of correos) {
      const servidor = servidores.get(correo.servidorPublicoId);
      const declaracion = declaracionPorId.get(correo.declaracionId);
      // Igual que el viejo: sin servidor o declaración vigente no hay fila.
      if (!servidor || !declaracion) continue;
      filas.push({
        nombre: mayusculas(servidor.nombre),
        primerApellido: mayusculas(servidor.primerApellido),
        segundoApellido: mayusculas(servidor.segundoApellido),
        curp: mayusculas(servidor.curp),
        cargo: mayusculas(servidor.cargo),
        dependencia: mayusculas(servidor.dependencia?.nombre),
        direccion: mayusculas(servidor.direccion?.nombre),
        departamento: mayusculas(servidor.departamento?.nombre),
        nivelCargo: servidor.nivelCargo ?? '',
        tipoMovimiento:
          valorTipo.get(Number(declaracion.tipoMovimientoId)) ?? '',
        fechaDeclaracion: declaracion.fechaDeclaracion,
        envio: declaracion.fechaEnvio
          ? `ENVIADA EL: ${declaracion.fechaEnvio}`
          : 'SIN ENVIO',
        estadoSp: declaracion.obligado ? 'OBLIGADO' : 'NO OBLIGADO',
        correoEnviado: correo.total,
        tipoCorreo: tipo,
        oficiosGenerados: correo.totalOficiosGenerados,
        noOficio: correo.noOficio,
        fechaElaboracion: correo.fechaEnvio,
      });
    }
    return this.excel.generar(
      'Correos',
      columnasCorreo(tipo),
      ordenarPorNombre(filas),
    );
  }

  /**
   * Excel general (PDFController::general): declaraciones obligadas de un
   * movimiento, de una dependencia o de todas. Enviadas: fecha de envío en el
   * rango; no enviadas: fecha de declaración en el rango y sin envío.
   */
  async general(p: ParametrosGeneral): Promise<Buffer> {
    return this.excelDeclaraciones('General', p.dependenciaId, {
      tipoMovimientoId: p.tipoMovimientoId,
      obligado: { [Op.ne]: false },
      ...(p.enviados
        ? { fechaEnvio: { [Op.between]: [p.fechaInicio, p.fechaFin] } }
        : {
            fechaDeclaracion: { [Op.between]: [p.fechaInicio, p.fechaFin] },
            fechaEnvio: null,
          }),
    });
  }

  /**
   * Excel de no obligados (PDFController::NObligados): declaraciones marcadas
   * como no obligadas de un movimiento, con fecha de declaración en el rango,
   * enviadas o no. Mismas 18 columnas que el general.
   */
  async noObligados(p: ParametrosNoObligados): Promise<Buffer> {
    return this.excelDeclaraciones('No obligados', p.dependenciaId, {
      tipoMovimientoId: p.tipoMovimientoId,
      obligado: false,
      fechaDeclaracion: { [Op.between]: [p.fechaInicio, p.fechaFin] },
    });
  }

  /** Servidores de la dependencia (o todos) + sus declaraciones que cumplen la condición. */
  async excelDeclaraciones(
    hoja: string,
    dependenciaId: number | null,
    condicion: WhereOptions,
  ): Promise<Buffer> {
    const servidores = await this.servidorModel.findAll({
      where: dependenciaId === null ? {} : { tipoDependenciaId: dependenciaId },
      include: [
        TipoDependencia,
        TipoDireccion,
        TipoDepartamento,
        { model: User, attributes: ['id', 'servidorPublicoId', 'email'] },
      ],
    });
    const servidorPorId = new Map(servidores.map((s) => [Number(s.id), s]));

    const declaraciones =
      servidores.length === 0
        ? []
        : await this.declaracionModel.findAll({
            where: {
              servidorPublicoId: [...servidorPorId.keys()],
              ...condicion,
            },
            order: [['id', 'ASC']],
          });

    const tipos = await this.tipoMovimientoModel.findAll({ paranoid: false });
    const valorTipo = new Map(tipos.map((t) => [Number(t.id), t.valor]));
    const hoy = hoyMexico();

    const filas: Record<string, unknown>[] = [];
    for (const d of declaraciones) {
      const servidor = servidorPorId.get(Number(d.servidorPublicoId));
      if (!servidor) continue;
      const tipoMovimientoId = Number(d.tipoMovimientoId);
      filas.push(
        filaGeneral(
          servidor,
          d,
          valorTipo.get(tipoMovimientoId) ?? '',
          estatusGeneral({
            tipoMovimientoId,
            fechaDeclaracion: d.fechaDeclaracion,
            fechaEnvio: d.fechaEnvio,
            hoy,
          }),
        ),
      );
    }
    return this.excel.generar(hoja, columnasGeneral(), ordenarPorNombre(filas));
  }

  // ---- Apoyo ----

  private async servidoresPorId(
    ids: number[],
  ): Promise<Map<number, ServidorPublico>> {
    const unicos = [...new Set(ids.map(Number))];
    if (unicos.length === 0) return new Map();
    const servidores = await this.servidorModel.findAll({
      where: { id: unicos },
      include: [TipoDependencia, TipoDireccion, TipoDepartamento],
    });
    return new Map(servidores.map((s) => [Number(s.id), s]));
  }

  async filas(
    declaraciones: Declaracion[],
    estatusDe: (d: Declaracion) => string | null,
  ): Promise<FilaReporte[]> {
    // Primero se filtra por estatus y después se piden servidores y tipos.
    const elegidas = declaraciones
      .map((d) => ({ d, estatus: estatusDe(d) }))
      .filter((x): x is { d: Declaracion; estatus: string } => !!x.estatus);
    if (elegidas.length === 0) return [];

    const [servidores, tipos] = await Promise.all([
      this.servidoresPorId(elegidas.map((x) => x.d.servidorPublicoId)),
      this.tipoMovimientoModel.findAll({ paranoid: false }),
    ]);
    const valorTipo = new Map(tipos.map((t) => [Number(t.id), t.valor]));

    const filas: FilaReporte[] = [];
    for (const { d, estatus } of elegidas) {
      const s = servidores.get(Number(d.servidorPublicoId));
      if (!s) continue;
      filas.push({
        id: Number(d.id),
        servidorId: Number(s.id),
        nombre: s.nombre,
        primerApellido: s.primerApellido,
        segundoApellido: s.segundoApellido,
        curp: s.curp,
        cargo: s.cargo,
        dependencia: s.dependencia?.nombre ?? '',
        direccion: s.direccion?.nombre ?? '',
        departamento: s.departamento?.nombre ?? '',
        tipoMovimientoId: Number(d.tipoMovimientoId),
        tipoMovimiento: valorTipo.get(Number(d.tipoMovimientoId)) ?? '',
        fechaDeclaracion: d.fechaDeclaracion,
        fechaEnvio: d.fechaEnvio,
        estatus,
      });
    }
    return filas;
  }
}
