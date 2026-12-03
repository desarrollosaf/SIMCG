import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/sequelize';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { Op, Transaction, WhereOptions } from 'sequelize';
import { Sequelize } from 'sequelize-typescript';
import { traducir } from '../common/filters/all-exceptions.filter';
import { validarCurpContraDatos } from '../common/curp-nombre';
import {
  Declaracion,
  ESTATUS_DECLARACION_INICIAL,
  MOTIVO_NO_OBLIGADO_OTRO,
} from '../database/models/declaracion.model';
import { EquivalenciaAdscripcion } from '../database/models/equivalencia-adscripcion.model';
import { ServidorPublico } from '../database/models/servidor-publico.model';
import { TipoDepartamento } from '../database/models/tipo-departamento.model';
import { TipoDependencia } from '../database/models/tipo-dependencia.model';
import { TipoDireccion } from '../database/models/tipo-direccion.model';
import { TIPO_MOV_INTERESES } from '../database/models/tipo-movimiento-mcg.model';
import { CrearServidorDto } from '../servidores/dto/crear-servidor.dto';
import { ServidoresService } from '../servidores/servidores.service';
import type { ArchivoSubido } from '../common/archivo-subido';
import {
  Catalogos,
  ResolutorAdscripcion,
  SalidaFila,
  llaveDe,
} from './adscripcion';
import {
  CAMPOS_SERVIDORES,
  Mapeo,
  camposFaltantes,
  normalizarTitulo,
  detectarMapeo,
  sugerirColumna,
} from './columnas-servidores';
import { Tabla, leerTabla, parsearFechaFlexible } from './tabla';
import {
  FilasCreadas,
  copiarArbolDeclaracion,
  deshacerCopia,
} from './copiar-declaracion';

// Campos que debe traer el renglón de un servidor público nuevo (alta). La CURP,
// el tipo y la fecha del movimiento se revisan siempre, para altas y movimientos.
const REQUERIDAS_ALTA = [
  'nombre',
  'primer_apellido',
  'rfc',
  'homoclave',
  'fecha_inicio',
  'cargo',
  'nivel_cargo',
  'honorarios',
];

// Propiedad del DTO -> columna del CSV (para hablarle al usuario en sus términos).
const COLUMNA_DE: Record<string, string> = {
  nombre: 'nombre',
  primerApellido: 'primer_apellido',
  segundoApellido: 'segundo_apellido',
  curp: 'curp',
  rfc: 'rfc',
  homoclave: 'homoclave',
  fechaInicio: 'fecha_inicio',
  cargo: 'cargo',
  nivelCargo: 'nivel_cargo',
  cveIssemym: 'cve_issemym',
  tipoDependenciaId: 'dependencia_id',
  tipoDireccionId: 'direccion_id',
  tipoDepartamentoId: 'departamento_id',
  honorarios: 'honorarios',
  tipoMovimientoId: 'tipo_movimiento',
  fechaDeclaracion: 'fecha_movimiento',
};

// alta = la CURP no está en el padrón (servidor público nuevo);
// movimiento = la CURP ya existe y recibe un movimiento nuevo.
export type AccionFila = 'alta' | 'movimiento';

// Cambios que un movimiento aplica al servidor público existente.
export interface PlanMovimiento {
  // null = se conserva el valor actual.
  cargo: string | null;
  nivelCargo: string | null;
  cveIssemym: string | null;
  // Adscripción final (ya resuelta; conserva la actual si no se encontró).
  dependenciaId: number | null;
  direccionId: number | null;
  departamentoId: number | null;
}

export interface FilaServidorAnalizada {
  // Índice del archivo (0 si se analiza uno solo).
  archivo: number;
  renglon: number;
  curp: string | null;
  nombre: string | null;
  errores: string[];
  avisos: string[];
  accion: AccionFila | null;
  // Como el sistema anterior: solo el valor 1 marca al servidor como NO obligado.
  obligado: boolean;
  tipoMovimientoId: number | null;
  fechaDeclaracion: string | null;
  // Datos para crear al servidor (solo altas sin errores).
  alta: CrearServidorDto | null;
  // Cambios para un servidor existente (solo movimientos sin errores).
  movimiento: PlanMovimiento | null;
  // Lo que se pudo leer del renglón (aunque tenga errores); null en lo que no se pudo.
  datos: DatosFila | null;
  // El único motivo por el que no pasa es que el movimiento ya está en la base.
  yaRegistrado: boolean;
}

// Lo que el usuario decidió en la previsualización.
export interface OpcionesCarga {
  mapeo?: Record<string, number | null>;
  // Renglones que el usuario quiere importar (si no viene, todos los válidos).
  renglones?: number[];
}

// Datos clave de un renglón válido, con nombres legibles, tal como se guardarán.
export interface DatosFila {
  cargo: string | null;
  nivelCargo: string | null;
  dependencia: string | null;
  direccion: string | null;
  departamento: string | null;
  tipoMovimiento: string | null;
  fechaMovimiento: string | null;
}

const NOMBRE_TIPO_MOVIMIENTO: Record<number, string> = {
  1: 'Ingreso',
  2: 'Reingreso',
  3: 'Modificación',
  4: 'Conclusión',
};

export interface Analisis {
  nombre: string;
  // Mensaje si el archivo no se pudo leer (solo en el análisis tolerante).
  error: string | null;
  tabla: Tabla;
  campos: CampoMapeado[];
  faltantes: string[];
  filas: FilaServidorAnalizada[];
}

export interface CampoMapeado {
  clave: string;
  etiqueta: string;
  requerido: boolean;
  indice: number | null;
  automatico: boolean;
  sugerencia: number | null;
}

// Campos escalares que un movimiento nuevo hereda de la declaración anterior.
const CAMPOS_HEREDADOS = [
  'correoInstitucional',
  'correoPersonal',
  'telefonoCasa',
  'telefonoPersonal',
  'situacionPersonalId',
  'regimenMatrimonialId',
  'honorarios',
  'paisId',
  'nacionalidad',
  'nacionalidadId',
  'regimenEspecificar',
  'observaciones',
  'regimenMatrimonial',
] as const;

// Archivo ya leído, con sus columnas reconocidas y sus renglones.
interface Preparado {
  nombre: string;
  tabla: Tabla;
  campos: CampoMapeado[];
  faltantes: string[];
  renglones: { renglon: number; valores: Record<string, string> }[];
  tituloDe: (clave: string) => string;
  error: string | null;
}

// Servidores públicos del padrón, localizados por CURP y por RFC + homoclave.
interface Padron {
  porCurp: Map<string, ServidorPublico>;
  porRfc: Map<string, ServidorPublico>;
}

const LOTE_CONSULTA = 500;

const mayus = (v: string | null | undefined) => (v ?? '').trim().toUpperCase();
const llaveRfc = (rfc: string | null, homoclave: string | null) =>
  `${mayus(rfc)}|${mayus(homoclave)}`;

// Un renglón con errores no se puede guardar.
function limpiarFila(fila: FilaServidorAnalizada): void {
  fila.alta = null;
  fila.movimiento = null;
}

const movimientoYaRegistrado = (tipo: number, fecha: string): string =>
  `Este movimiento ya está registrado (${NOMBRE_TIPO_MOVIMIENTO[tipo] ?? tipo}, ${fechaLegible(fecha)})`;

const fechaLegible = (iso: string): string =>
  iso.split('-').reverse().join('/');

// Persona nueva que se está por dar de alta: sus movimientos posteriores en el
// lote se evalúan contra estos datos, como si ya estuviera en el padrón.
function servidorDeAlta(
  v: Record<string, string>,
  ads: SalidaFila,
): ServidorPublico {
  return {
    nombre: v.nombre,
    primerApellido: v.primer_apellido,
    segundoApellido: v.segundo_apellido,
    curp: v.curp,
    rfc: v.rfc,
    homoclave: v.homoclave,
    cargo: v.cargo.toUpperCase(),
    nivelCargo: v.nivel_cargo.toUpperCase(),
    cveIssemym: v.cve_issemym,
    tipoDependenciaId: ads.dependenciaId,
    tipoDireccionId: ads.direccionId,
    tipoDepartamentoId: ads.departamentoId,
  } as unknown as ServidorPublico;
}

const vacioANulo = (v: string): string | null => (v === '' ? null : v);

// Convierte la excepción de una validación de BD en el texto de su error.
function mensajeDe(error: unknown): string | null {
  if (!(error instanceof HttpException)) return null;
  const cuerpo = error.getResponse();
  if (typeof cuerpo === 'string') return cuerpo;
  const mensaje = (cuerpo as { message?: unknown }).message;
  return Array.isArray(mensaje) ? mensaje.join(', ') : String(mensaje);
}

@Injectable()
export class CargaRegistrosService {
  private readonly logger = new Logger(CargaRegistrosService.name);

  constructor(
    @InjectConnection() private readonly sequelize: Sequelize,
    @InjectModel(ServidorPublico)
    private readonly servidorModel: typeof ServidorPublico,
    @InjectModel(Declaracion, 'declaranet')
    private readonly declaracionModel: typeof Declaracion,
    private readonly servidoresService: ServidoresService,
    @InjectModel(TipoDependencia)
    private readonly dependenciaModel: typeof TipoDependencia,
    @InjectModel(TipoDireccion)
    private readonly direccionModel: typeof TipoDireccion,
    @InjectModel(TipoDepartamento)
    private readonly departamentoModel: typeof TipoDepartamento,
    @InjectModel(EquivalenciaAdscripcion)
    private readonly equivalenciaModel: typeof EquivalenciaAdscripcion,
  ) {}

  async previsualizar(
    archivo: ArchivoSubido | undefined,
    opciones: OpcionesCarga = {},
  ) {
    const a = await this.analizar(archivo, opciones);
    return this.resumenArchivo(a, 0);
  }

  // Un archivo analizado, tal como lo ve el usuario en la previsualización.
  private resumenArchivo(a: Analisis, indice: number) {
    const validas = a.filas.filter((f) => f.errores.length === 0);
    const yaRegistradas = a.filas.filter((f) => f.yaRegistrado).length;
    return {
      indice,
      nombre: a.nombre,
      error: a.error,
      formato: a.tabla.formato,
      // false si falta alguna columna obligatoria: el usuario debe indicar cuál es.
      listo: a.error === null && a.faltantes.length === 0,
      faltantes: a.faltantes,
      columnas: a.tabla.encabezados.map((titulo, i) => ({
        indice: i,
        titulo,
      })),
      campos: a.campos,
      total: a.filas.length,
      validas: validas.length,
      // Los ya registrados no cuentan como errores: tienen su propio estado.
      conErrores: a.filas.length - validas.length - yaRegistradas,
      yaRegistradas,
      // Renglones válidos que dejan algún aviso (pasan, pero conviene revisarlos).
      conAvisos: validas.filter((f) => f.avisos.length > 0).length,
      altas: validas.filter((f) => f.accion === 'alta').length,
      movimientos: validas.filter((f) => f.accion === 'movimiento').length,
      filas: a.filas.map(
        ({
          renglon,
          curp,
          nombre,
          accion,
          errores,
          avisos,
          datos,
          yaRegistrado,
        }) => ({
          archivo: indice,
          renglon,
          curp,
          nombre,
          accion,
          errores,
          avisos,
          datos,
          yaRegistrado,
        }),
      ),
    };
  }

  // Previsualiza varios archivos como un solo conjunto (ver analizarVarios).
  async previsualizarVarios(
    entradas: { archivo: ArchivoSubido; opciones?: OpcionesCarga }[],
  ) {
    const analisis = await this.analizarVarios(entradas, true);
    const archivos = analisis.map((a, i) => this.resumenArchivo(a, i));
    const suma = (
      campo:
        | 'total'
        | 'validas'
        | 'conErrores'
        | 'conAvisos'
        | 'yaRegistradas'
        | 'altas'
        | 'movimientos',
    ) => archivos.reduce((t, a) => t + a[campo], 0);
    return {
      archivos,
      total: suma('total'),
      validas: suma('validas'),
      conErrores: suma('conErrores'),
      conAvisos: suma('conAvisos'),
      yaRegistradas: suma('yaRegistradas'),
      altas: suma('altas'),
      movimientos: suma('movimientos'),
    };
  }

  /**
   * Procesa solo los renglones válidos, uno por uno (como el sistema anterior):
   * CURP que no está en el padrón -> alta con su primera declaración; CURP
   * existente -> actualiza lo que el archivo trae y crea una declaración nueva
   * con los datos copiados de la anterior. Cada renglón va en su propia
   * transacción; si falla se revierte y se reporta en `fallidos` sin detener los demás.
   */
  async confirmar(
    archivo: ArchivoSubido | undefined,
    actorId: number,
    opciones: OpcionesCarga = {},
  ) {
    const analisis = await this.analizar(archivo, opciones);
    this.exigirColumnas(analisis);
    const r = await this.confirmarAnalisis(
      [analisis],
      opciones.renglones
        ? [{ archivo: 0, renglones: opciones.renglones }]
        : null,
      actorId,
    );
    return {
      ...r,
      fallidos: r.fallidos.map(({ renglon, mensaje }) => ({
        renglon,
        mensaje,
      })),
    };
  }

  /**
   * Confirma varios archivos a la vez: se revalida todo y los renglones elegidos
   * de todos los archivos se registran en orden cronológico de su fecha de
   * movimiento (el más antiguo primero), para que el último quede como la
   * situación actual de la persona.
   */
  async confirmarVarios(
    entradas: { archivo: ArchivoSubido; opciones?: OpcionesCarga }[],
    seleccion: { archivo: number; renglones: number[] }[],
    actorId: number,
  ) {
    const analisis = await this.analizarVarios(entradas, true);
    for (const s of seleccion) {
      const a = analisis[s.archivo];
      if (!a) throw new BadRequestException('La selección no es válida');
      if (a.error) {
        throw new BadRequestException(`${a.nombre}: ${a.error}`);
      }
      this.exigirColumnas(a);
    }
    return this.confirmarAnalisis(analisis, seleccion, actorId);
  }

  private exigirColumnas(analisis: Analisis): void {
    if (analisis.faltantes.length === 0) return;
    const nombres = analisis.campos
      .filter((c) => analisis.faltantes.includes(c.clave))
      .map((c) => c.etiqueta);
    throw new BadRequestException(
      `Indica a qué columna del archivo corresponde: ${nombres.join(', ')}`,
    );
  }

  private async confirmarAnalisis(
    analisis: Analisis[],
    seleccion: { archivo: number; renglones: number[] }[] | null,
    actorId: number,
  ) {
    // Se revalida todo; solo se procesan los renglones válidos que el usuario eligió.
    const elegidos = seleccion
      ? new Map(seleccion.map((s) => [s.archivo, new Set(s.renglones)]))
      : null;
    const nombreDe = (fila: FilaServidorAnalizada) =>
      analisis[fila.archivo].nombre;
    const total = analisis.reduce((t, a) => t + a.filas.length, 0);
    const validas = analisis
      .flatMap((a) => a.filas)
      .filter(
        (f) =>
          f.errores.length === 0 &&
          (f.alta || f.movimiento) &&
          (elegidos === null || elegidos.get(f.archivo)?.has(f.renglon)),
      )
      // Orden cronológico; en empate, el de archivo y renglón.
      .sort(
        (a, b) =>
          (a.fechaDeclaracion ?? '').localeCompare(b.fechaDeclaracion ?? '') ||
          a.archivo - b.archivo ||
          a.renglon - b.renglon,
      );
    if (validas.length === 0) {
      throw new BadRequestException(
        elegidos
          ? 'Ninguno de los renglones seleccionados es válido para cargar'
          : 'No hay renglones válidos para cargar',
      );
    }

    let nuevos = 0;
    let actualizados = 0;
    let conAvisos = 0;
    const fallidos: { archivo: string; renglon: number; mensaje: string }[] =
      [];
    for (const fila of validas) {
      try {
        const accion = await this.procesarFila(fila);
        if (accion === 'alta') nuevos++;
        else actualizados++;
        if (fila.avisos.length > 0) conAvisos++;
      } catch (error) {
        const mensaje = mensajeDe(error);
        if (!mensaje) {
          this.logger.error(
            `Renglón ${fila.renglon} de la carga de servidores públicos: ${String(error)}`,
          );
        }
        fallidos.push({
          archivo: nombreDe(fila),
          renglon: fila.renglon,
          mensaje: mensaje ?? 'Error inesperado al guardar el renglón',
        });
      }
    }

    this.logger.log(
      `Usuario ${actorId} cargó servidores públicos por archivo: ${nuevos} altas, ${actualizados} movimientos, ${fallidos.length} fallidos`,
    );
    const insertados = nuevos + actualizados;
    return {
      insertados,
      nuevos,
      actualizados,
      conAvisos,
      omitidos: total - insertados,
      fallidos,
    };
  }

  // Un renglón completo: servidor (cddiputados, transacción) + declaración y su
  // árbol (declaranet, MyISAM: sin transacciones, se compensa a mano).
  private async procesarFila(fila: FilaServidorAnalizada): Promise<AccionFila> {
    const transaction = await this.sequelize.transaction();
    const creadas: FilasCreadas = new Map();
    let declaracion: Declaracion | null = null;
    try {
      // Se repite dentro de la transacción: el padrón pudo cambiar desde la previsualización.
      const curp = fila.curp ?? '';
      const padron = await this.cargarPadron(
        [curp],
        fila.alta ? [fila.alta.rfc] : [],
        transaction,
      );
      const servidorActual = padron.porCurp.get(curp);

      const estado = {
        obligado: fila.obligado,
        motivoNoObligadoId: fila.obligado ? null : MOTIVO_NO_OBLIGADO_OTRO,
      };
      const tipoMovimientoId = fila.tipoMovimientoId!;
      const fechaDeclaracion = fila.fechaDeclaracion!;
      let accion: AccionFila;
      // La acción se decide con el estado actual de la base: si una alta encuentra
      // que la CURP ya existe (se creó antes en este mismo lote), es un movimiento.
      const plan: PlanMovimiento | null =
        fila.movimiento ??
        (servidorActual && fila.alta ? planDesdeAlta(fila.alta) : null);
      if (plan) {
        accion = 'movimiento';
        const servidor = servidorActual;
        if (!servidor) {
          throw new ConflictException(
            'La persona no está en el padrón (¿falló su alta?); no se registró este movimiento',
          );
        }
        // Se revisa de nuevo aquí: el movimiento pudo registrarse desde la previsualización.
        const yaExiste = await this.declaracionModel.count({
          where: {
            servidorPublicoId: servidor.id,
            tipoMovimientoId,
            fechaDeclaracion,
          },
        });
        if (yaExiste > 0) {
          throw new ConflictException(
            movimientoYaRegistrado(tipoMovimientoId, fechaDeclaracion),
          );
        }
        const previa = await this.declaracionModel.findOne({
          where: {
            servidorPublicoId: servidor.id,
            tipoMovimientoId: { [Op.ne]: TIPO_MOV_INTERESES },
          },
          order: [['id', 'DESC']],
        });
        const cambios: Partial<ServidorPublico> = {
          tipoDireccionId: plan.direccionId,
          tipoDepartamentoId: plan.departamentoId,
        };
        if (plan.dependenciaId !== null) {
          cambios.tipoDependenciaId = plan.dependenciaId;
        }
        if (plan.cargo !== null) cambios.cargo = plan.cargo;
        if (plan.nivelCargo !== null) cambios.nivelCargo = plan.nivelCargo;
        if (plan.cveIssemym !== null) cambios.cveIssemym = plan.cveIssemym;
        await servidor.update(cambios, { transaction });

        const heredados: Record<string, unknown> = {};
        if (previa) {
          for (const campo of CAMPOS_HEREDADOS)
            heredados[campo] = previa[campo];
        } else {
          heredados.honorarios = servidor.honorarios;
        }
        declaracion = await this.declaracionModel.create({
          ...heredados,
          servidorPublicoId: servidor.id,
          tipoMovimientoId,
          fechaDeclaracion,
          estatusDeclaracionId: ESTATUS_DECLARACION_INICIAL,
          ...estado,
          cargo: plan.cargo ?? servidor.cargo,
          nivelCargo: plan.nivelCargo ?? servidor.nivelCargo,
        });
        if (previa) {
          await copiarArbolDeclaracion(
            this.conexionDeclaranet(),
            previa.id,
            declaracion.id,
            creadas,
          );
        }
      } else {
        accion = 'alta';
        const dto = fila.alta!;
        const dueno = padron.porRfc.get(llaveRfc(dto.rfc, dto.homoclave));
        if (dueno) throw new ConflictException(mensajeConflictoRfc(dueno));
        const servidor = await this.servidorModel.create(
          this.servidoresService.atributos(dto, {
            fechaInicio: dto.fechaInicio,
          }),
          { transaction },
        );
        declaracion = await this.declaracionModel.create({
          servidorPublicoId: servidor.id,
          tipoMovimientoId,
          fechaDeclaracion,
          estatusDeclaracionId: ESTATUS_DECLARACION_INICIAL,
          honorarios: dto.honorarios,
          ...estado,
          cargo: dto.cargo,
          nivelCargo: dto.nivelCargo,
        });
      }

      await transaction.commit();
      return accion;
    } catch (error) {
      await transaction.rollback().catch(() => undefined);
      // Compensación: lo creado en declaranet no tiene transacción que lo respalde.
      await deshacerCopia(this.conexionDeclaranet(), creadas).catch(
        (e: unknown) =>
          this.logger.error(
            `No se pudo deshacer la copia de la declaración del renglón ${fila.renglon}: ${String(e)}`,
          ),
      );
      if (declaracion) {
        const huerfana = declaracion;
        await huerfana
          .destroy({ force: true })
          .catch((e: unknown) =>
            this.logger.error(
              `No se pudo borrar la declaración ${huerfana.id} huérfana: ${String(e)}`,
            ),
          );
      }
      throw error;
    }
  }

  // Movimientos (servidor|tipo|fecha) que ya tienen declaración, en pocas consultas.
  private async cargarMovimientosRegistrados(
    servidorIds: number[],
  ): Promise<Set<string>> {
    const llaves = new Set<string>();
    for (let i = 0; i < servidorIds.length; i += LOTE_CONSULTA) {
      const filas = await this.declaracionModel.findAll({
        where: {
          servidorPublicoId: {
            [Op.in]: servidorIds.slice(i, i + LOTE_CONSULTA),
          },
        },
        attributes: [
          'servidorPublicoId',
          'tipoMovimientoId',
          'fechaDeclaracion',
        ],
        raw: true,
      });
      for (const d of filas) {
        llaves.add(
          `${Number(d.servidorPublicoId)}|${Number(d.tipoMovimientoId)}|${d.fechaDeclaracion}`,
        );
      }
    }
    return llaves;
  }

  private conexionDeclaranet(): Sequelize {
    return this.declaracionModel.sequelize as Sequelize;
  }

  // Servidores públicos del padrón con esas CURP o RFC (en lotes), indexados para
  // identificar a la persona por CURP y detectar RFC + homoclave ajenos.
  private async cargarPadron(
    curps: string[],
    rfcs: string[],
    transaction?: Transaction,
  ): Promise<Padron> {
    const padron: Padron = { porCurp: new Map(), porRfc: new Map() };
    const total = Math.max(curps.length, rfcs.length);
    for (let i = 0; i < total; i += LOTE_CONSULTA) {
      const c = curps.slice(i, i + LOTE_CONSULTA);
      const r = rfcs.slice(i, i + LOTE_CONSULTA);
      const o: WhereOptions<ServidorPublico>[] = [];
      if (c.length > 0) o.push({ curp: { [Op.in]: c } });
      if (r.length > 0) o.push({ rfc: { [Op.in]: r } });
      const encontrados = await this.servidorModel.findAll({
        where: { [Op.or]: o },
        transaction,
      });
      for (const s of encontrados) {
        if (s.curp) padron.porCurp.set(mayus(s.curp), s);
        if (s.rfc && s.homoclave) {
          padron.porRfc.set(llaveRfc(s.rfc, s.homoclave), s);
        }
      }
    }
    return padron;
  }

  private async cargarCatalogos(): Promise<Catalogos> {
    const [dependencias, direcciones, departamentos] = await Promise.all([
      this.dependenciaModel.findAll({ attributes: ['id', 'nombre'] }),
      this.direccionModel.findAll({
        attributes: ['id', 'nombre', 'dependenciaId'],
      }),
      this.departamentoModel.findAll({
        attributes: ['id', 'nombre', 'dependenciaId', 'direccionId'],
      }),
    ]);
    return {
      dependencias: dependencias.map((d) => ({
        id: Number(d.id),
        nombre: d.nombre,
      })),
      direcciones: direcciones.map((d) => ({
        id: Number(d.id),
        nombre: d.nombre,
        dependenciaId: Number(d.dependenciaId),
      })),
      departamentos: departamentos.map((d) => ({
        id: Number(d.id),
        nombre: d.nombre,
        dependenciaId: Number(d.dependenciaId),
        direccionId: Number(d.direccionId),
      })),
    };
  }

  // Resolutor con las equivalencias que ya estaban guardadas (ya no se piden nuevas).
  private async crearResolutor(
    catalogos: Catalogos,
  ): Promise<ResolutorAdscripcion> {
    const guardadas = await this.equivalenciaModel.findAll();
    const mapa = new Map<string, number>();
    for (const g of guardadas) {
      mapa.set(
        llaveDe({
          nivel: g.nivel,
          claveArchivo: g.claveArchivo,
          nombreArchivo: g.nombreArchivo,
          contexto: g.contexto,
        }),
        Number(g.catalogoId),
      );
    }
    return new ResolutorAdscripcion(catalogos, mapa);
  }

  // Lee el archivo (Excel o CSV), reconoce las columnas por su título e identifica
  // a cada persona por CURP para decidir si el renglón es alta o movimiento.
  async analizar(
    archivo: ArchivoSubido | undefined,
    opciones: OpcionesCarga = {},
  ): Promise<Analisis> {
    const [analisis] = await this.analizarVarios(
      [{ archivo, opciones }],
      false,
    );
    return analisis;
  }

  // Lee un archivo y reconoce sus columnas (sin tocar la base de datos).
  private prepararArchivo(
    archivo: ArchivoSubido | undefined,
    opciones: OpcionesCarga,
  ): Preparado {
    const tabla = leerTabla(archivo);
    const { encabezados } = tabla;
    const automatico = detectarMapeo(encabezados);
    const mapeo: Mapeo = { ...automatico };
    for (const [clave, indice] of Object.entries(opciones.mapeo ?? {})) {
      if (!(clave in mapeo)) continue;
      const valido =
        indice === null ||
        (Number.isInteger(indice) &&
          indice >= 0 &&
          indice < encabezados.length);
      if (!valido) {
        throw new BadRequestException(
          'Una de las columnas elegidas no existe en el archivo',
        );
      }
      mapeo[clave] = indice;
    }

    const faltantes = camposFaltantes(mapeo);
    const usadas = new Set(
      Object.values(mapeo).filter((i): i is number => i !== null),
    );
    const campos: CampoMapeado[] = CAMPOS_SERVIDORES.map((c) => ({
      clave: c.clave,
      etiqueta: c.etiqueta,
      requerido: c.requerido,
      indice: mapeo[c.clave],
      automatico:
        mapeo[c.clave] !== null && mapeo[c.clave] === automatico[c.clave],
      sugerencia:
        mapeo[c.clave] === null && faltantes.includes(c.clave)
          ? sugerirColumna(c, encabezados, usadas)
          : null,
    }));

    const tituloDe = (clave: string): string => {
      const alterno =
        clave === 'dependencia_id' && mapeo['dependencia'] !== null
          ? 'dependencia'
          : clave;
      const indice = mapeo[alterno];
      const etiqueta =
        CAMPOS_SERVIDORES.find((c) => c.clave === alterno)?.etiqueta ?? clave;
      return indice !== null ? encabezados[indice] || etiqueta : etiqueta;
    };

    // Valores de cada renglón por campo.
    const renglones =
      faltantes.length > 0
        ? []
        : tabla.filas.map(({ renglon, celdas }) => {
            const valores: Record<string, string> = {};
            for (const campo of CAMPOS_SERVIDORES) {
              const indice = mapeo[campo.clave];
              valores[campo.clave] =
                indice === null ? '' : (celdas[indice] ?? '').trim();
            }
            return { renglon, valores };
          });
    return {
      nombre: archivo?.originalname ?? '',
      tabla,
      campos,
      faltantes,
      renglones,
      tituloDe,
      error: null,
    };
  }

  /**
   * Analiza varios archivos como un solo conjunto: las filas se evalúan en orden
   * de fecha de movimiento, de modo que la primera de una CURP nueva es el alta y
   * las siguientes (de cualquier archivo) son movimientos de esa persona. Un mismo
   * movimiento (CURP + tipo + fecha) repetido no pasa; si la CURP trae movimientos
   * distintos, todos pasan con un aviso. Con `tolerante`, un archivo ilegible se
   * reporta en su `error` en lugar de detener a los demás.
   */
  async analizarVarios(
    entradas: {
      archivo: ArchivoSubido | undefined;
      opciones?: OpcionesCarga;
    }[],
    tolerante: boolean,
  ): Promise<Analisis[]> {
    const preparados: Preparado[] = entradas.map((e) => {
      try {
        return this.prepararArchivo(e.archivo, e.opciones ?? {});
      } catch (error) {
        if (!tolerante) throw error;
        return {
          nombre: e.archivo?.originalname ?? '',
          tabla: { formato: 'csv', encabezados: [], filas: [] },
          campos: [],
          faltantes: [],
          renglones: [],
          tituloDe: (c: string) => c,
          error: mensajeDe(error) ?? 'No se pudo leer el archivo',
        };
      }
    });

    const todos = preparados.flatMap((p, archivo) =>
      p.renglones.map((r) => ({
        archivo,
        renglon: r.renglon,
        valores: r.valores,
        fecha: parsearFechaFlexible(r.valores.fecha_movimiento) ?? '9999-12-31',
      })),
    );
    // Primero lo más antiguo; en empate, el orden de archivo y renglón.
    todos.sort(
      (a, b) =>
        a.fecha.localeCompare(b.fecha) ||
        a.archivo - b.archivo ||
        a.renglon - b.renglon,
    );

    const filasPor: FilaServidorAnalizada[][] = preparados.map(() => []);
    if (todos.length > 0) {
      const catalogos = await this.cargarCatalogos();
      const unicos = (campo: string) => [
        ...new Set(todos.map((r) => mayus(r.valores[campo])).filter(Boolean)),
      ];
      const [resolutor, padron] = await Promise.all([
        this.crearResolutor(catalogos),
        this.cargarPadron(unicos('curp'), unicos('rfc')),
      ]);
      const registrados = await this.cargarMovimientosRegistrados(
        [...padron.porCurp.values()].map((sp) => Number(sp.id)),
      );

      // Primera aparición (por fecha) de cada CURP que no está en el padrón.
      const altas = new Map<
        string,
        {
          archivo: string;
          renglon: number;
          fila: FilaServidorAnalizada;
          servidor: ServidorPublico;
        }
      >();
      const rfcsVistos = new Map<
        string,
        { archivo: string; renglon: number }
      >();

      for (const { archivo, renglon, valores } of todos) {
        const p = preparados[archivo];
        const curp = mayus(valores.curp);
        const alta = curp ? altas.get(curp) : undefined;
        const servidor =
          (curp ? padron.porCurp.get(curp) : undefined) ?? alta?.servidor;
        const adscripcion = resolutor.resolverFila(
          {
            idDependencia: valores.dependencia_id,
            idDireccion: valores.direccion_id,
            idDepartamento: valores.departamento_id,
            cveDependencia: valores.cve_dependencia,
            dependencia: valores.dependencia,
            cveDireccion: valores.cve_direccion,
            direccion: valores.direccion,
            cveDepartamento: valores.cve_departamento,
            departamento: valores.departamento,
          },
          servidor
            ? {
                dependenciaId: numeroONulo(servidor.tipoDependenciaId),
                direccionId: numeroONulo(servidor.tipoDireccionId),
                departamentoId: numeroONulo(servidor.tipoDepartamentoId),
              }
            : null,
        );

        const fila = await this.analizarFila(
          renglon,
          valores,
          p.tituloDe,
          curp,
          servidor,
          adscripcion,
          padron,
          catalogos,
        );
        fila.archivo = archivo;

        // Ya hay una declaración de esta persona con el mismo tipo y fecha de movimiento.
        const enPadron = curp ? padron.porCurp.get(curp) : undefined;
        if (
          enPadron &&
          fila.tipoMovimientoId !== null &&
          fila.fechaDeclaracion !== null &&
          registrados.has(
            `${enPadron.id}|${fila.tipoMovimientoId}|${fila.fechaDeclaracion}`,
          )
        ) {
          fila.errores.push(
            movimientoYaRegistrado(
              fila.tipoMovimientoId,
              fila.fechaDeclaracion,
            ),
          );
          fila.yaRegistrado = true;
        }

        if (alta) {
          // Persona nueva: este movimiento se registra después de su alta.
          const origen = `«${alta.archivo}» renglón ${alta.renglon}`;
          if (alta.fila.errores.length > 0) {
            fila.errores.push(
              `La alta de esta persona (${origen}) no pasa; corrígela para registrar este movimiento`,
            );
          } else {
            fila.avisos.push(`Se registra después del alta de ${origen}`);
          }
        } else if (curp && !servidor) {
          // Dos altas con el mismo RFC y homoclave y otra CURP chocarían al guardar la segunda.
          if (fila.alta) {
            const llave = llaveRfc(fila.alta.rfc, fila.alta.homoclave);
            const antes = rfcsVistos.get(llave);
            if (antes !== undefined) {
              fila.errores.push(
                `El RFC y la homoclave ya aparecen en «${antes.archivo}» renglón ${antes.renglon} con otra CURP`,
              );
            } else {
              rfcsVistos.set(llave, { archivo: p.nombre, renglon });
            }
          }
          fila.alta = fila.errores.length > 0 ? null : fila.alta;
          altas.set(curp, {
            archivo: p.nombre,
            renglon,
            fila,
            servidor: servidorDeAlta(valores, adscripcion),
          });
        }
        if (fila.errores.length > 0) limpiarFila(fila);
        fila.datos ??= datosParciales(valores, adscripcion, fila, catalogos);
        filasPor[archivo].push(fila);
      }

      this.revisarMovimientosDeUnaPersona(preparados, filasPor);
      // «Ya registrado» solo si ese es el único motivo.
      for (const f of filasPor.flat()) {
        if (f.yaRegistrado && f.errores.length !== 1) f.yaRegistrado = false;
      }
    }

    return preparados.map((p, i) => ({
      nombre: p.nombre,
      tabla: p.tabla,
      campos: p.campos,
      faltantes: p.faltantes,
      error: p.error,
      filas: filasPor[i].sort((a, b) => a.renglon - b.renglon),
    }));
  }

  // Marca el movimiento repetido (misma CURP, tipo y fecha) y avisa cuando una
  // persona tiene varios movimientos distintos.
  private revisarMovimientosDeUnaPersona(
    preparados: Preparado[],
    filasPor: FilaServidorAnalizada[][],
  ): void {
    interface Ref {
      fila: FilaServidorAnalizada;
      archivo: string;
      llave: string | null;
    }
    const porCurp = new Map<string, Ref[]>();
    filasPor.forEach((filas, i) => {
      [...filas]
        .sort((a, b) => a.renglon - b.renglon)
        .forEach((fila) => {
          if (!fila.curp) return;
          const llave =
            fila.tipoMovimientoId !== null && fila.fechaDeclaracion !== null
              ? `${fila.tipoMovimientoId}|${fila.fechaDeclaracion}`
              : null;
          const lista = porCurp.get(fila.curp) ?? [];
          lista.push({ fila, archivo: preparados[i].nombre, llave });
          porCurp.set(fila.curp, lista);
        });
    });

    for (const lista of porCurp.values()) {
      if (lista.length < 2) continue;
      const vistos = new Map<string, Ref>();
      const repetidos = new Set<Ref>();
      for (const ref of lista) {
        if (ref.llave === null) continue;
        const antes = vistos.get(ref.llave);
        if (antes) {
          ref.fila.errores.push(
            `Movimiento repetido: ya está en «${antes.archivo}» renglón ${antes.fila.renglon}`,
          );
          limpiarFila(ref.fila);
          repetidos.add(ref);
        } else {
          vistos.set(ref.llave, ref);
        }
      }
      for (const ref of lista) {
        if (repetidos.has(ref)) continue;
        const otros = lista.filter(
          (o) =>
            o !== ref &&
            !repetidos.has(o) &&
            o.llave !== null &&
            o.llave !== ref.llave,
        );
        if (otros.length === 0) continue;
        const texto = otros
          .slice(0, 3)
          .map(
            (o) =>
              `«${o.archivo}» renglón ${o.fila.renglon} (${NOMBRE_TIPO_MOVIMIENTO[o.fila.tipoMovimientoId!] ?? o.fila.tipoMovimientoId}, ${fechaLegible(o.fila.fechaDeclaracion!)})`,
          )
          .join('; ');
        ref.fila.avisos.push(
          `Esta persona también tiene ${otros.length === 1 ? 'un movimiento' : 'otros movimientos'} en ${texto}${otros.length > 3 ? ' y más' : ''}; se registran en orden de fecha`,
        );
      }
    }
  }

  private async analizarFila(
    renglon: number,
    v: Record<string, string>,
    titulo: (campo: string) => string,
    curp: string,
    servidor: ServidorPublico | undefined,
    adscripcion: SalidaFila,
    padron: Padron,
    catalogos: Catalogos,
  ): Promise<FilaServidorAnalizada> {
    const errores: string[] = [];
    const avisos = [...adscripcion.avisos];
    // Propiedades cuyo error ya se explicó aquí (no repetir el del validador).
    const omitir = new Set<string>();

    // --- Lo que se exige a todos los renglones: CURP, tipo y fecha del movimiento.
    if (curp === '') {
      errores.push(`Falta el dato «${titulo('curp')}»`);
    }

    let tipoMovimientoId: number | null = null;
    if (v.tipo_movimiento === '') {
      errores.push(`Falta el dato «${titulo('tipo_movimiento')}»`);
    } else {
      const r = tipoDeMovimiento(v.tipo_movimiento);
      if (r.id !== null) tipoMovimientoId = r.id;
      else errores.push(r.error);
    }
    if (tipoMovimientoId === null) omitir.add('tipoMovimientoId');

    let fechaDeclaracion: string | null = null;
    if (v.fecha_movimiento === '') {
      errores.push(`Falta el dato «${titulo('fecha_movimiento')}»`);
    } else {
      fechaDeclaracion = parsearFechaFlexible(v.fecha_movimiento);
      if (!fechaDeclaracion) {
        errores.push('La fecha del movimiento no es válida (usa dd/mm/aaaa)');
      }
    }
    if (fechaDeclaracion === null) omitir.add('fechaDeclaracion');

    // Como el sistema anterior: 1 = no obligado; vacío u otro valor = obligado.
    const obligado = (v.obligado ?? '') !== '1';
    const base = {
      archivo: 0,
      renglon,
      curp: curp || null,
      errores,
      avisos,
      obligado,
      tipoMovimientoId,
      fechaDeclaracion,
      alta: null,
      movimiento: null,
      datos: null,
      yaRegistrado: false,
    };

    // La CURP no está en el padrón: se evalúa como alta.
    if (!servidor) {
      const nombre = nombreDelArchivo(v);
      if (curp === '') {
        return { ...base, nombre, accion: null };
      }
      const alta = await this.analizarAlta(
        v,
        titulo,
        curp,
        adscripcion,
        padron,
        errores,
        omitir,
        tipoMovimientoId,
        fechaDeclaracion,
      );
      const fila: FilaServidorAnalizada = {
        ...base,
        nombre,
        accion: 'alta',
        alta,
      };
      if (errores.length === 0 && alta) {
        fila.datos = datosDe(
          alta.cargo,
          alta.nivelCargo,
          adscripcion,
          tipoMovimientoId!,
          fechaDeclaracion!,
          catalogos,
        );
      }
      return fila;
    }

    // --- Movimiento: la persona ya está en el padrón; se conserva lo suyo.
    const plan = this.planMovimiento(v, servidor, adscripcion, avisos);
    if (errores.length === 0 && tipoMovimientoId !== null) {
      await this.validarTipo(tipoMovimientoId, errores);
    }
    const fila: FilaServidorAnalizada = {
      ...base,
      nombre: nombreDelServidor(servidor),
      accion: 'movimiento',
      movimiento: plan,
    };
    if (errores.length === 0) {
      fila.datos = datosDe(
        plan.cargo ?? servidor.cargo,
        plan.nivelCargo ?? servidor.nivelCargo,
        plan,
        tipoMovimientoId!,
        fechaDeclaracion!,
        catalogos,
      );
    }
    return fila;
  }

  private async validarTipo(tipo: number, errores: string[]): Promise<void> {
    try {
      await this.servidoresService.validarTipoMovimiento(tipo);
    } catch (error) {
      const mensaje = mensajeDe(error);
      if (!mensaje) throw error;
      errores.push(mensaje);
    }
  }

  // Datos del movimiento de una persona que ya existe: lo que venga y sea válido se
  // actualiza; lo vacío o inválido deja el valor actual (esto último con aviso).
  private planMovimiento(
    v: Record<string, string>,
    servidor: ServidorPublico,
    adscripcion: SalidaFila,
    avisos: string[],
  ): PlanMovimiento {
    const plan: PlanMovimiento = {
      cargo: null,
      nivelCargo: null,
      cveIssemym: null,
      dependenciaId: adscripcion.dependenciaId,
      direccionId: adscripcion.direccionId,
      departamentoId: adscripcion.departamentoId,
    };

    // El padrón manda: RFC y homoclave distintos solo se avisan.
    const rfc = mayus(v.rfc);
    if (rfc !== '' && rfc !== mayus(servidor.rfc)) {
      avisos.push(
        `El RFC del archivo (${rfc}) es distinto al registrado (${servidor.rfc ?? 'sin RFC'}); se conserva el registrado`,
      );
    }
    const homoclave = mayus(v.homoclave);
    if (homoclave !== '' && homoclave !== mayus(servidor.homoclave)) {
      avisos.push(
        `La homoclave del archivo (${homoclave}) es distinta a la registrada (${servidor.homoclave ?? 'sin homoclave'}); se conserva la registrada`,
      );
    }

    if (v.cargo !== '') {
      if (v.cargo.length <= 191) plan.cargo = v.cargo.toUpperCase();
      else {
        avisos.push(
          'El cargo del archivo excede 191 caracteres; se conserva el actual',
        );
      }
    }
    if (v.nivel_cargo !== '') {
      const nivel = v.nivel_cargo.toUpperCase();
      if (/^\d{2}-\d$/.test(nivel)) plan.nivelCargo = nivel;
      else {
        avisos.push(
          `El nivel del cargo «${v.nivel_cargo}» no tiene el formato 00-0; se conserva el actual`,
        );
      }
    }
    if (v.cve_issemym !== '') {
      if (/^\d{1,7}$/.test(v.cve_issemym)) plan.cveIssemym = v.cve_issemym;
      else {
        avisos.push(
          `La clave ISSEMYM «${v.cve_issemym}» no es válida (hasta 7 dígitos); se conserva la actual`,
        );
      }
    }
    return plan;
  }

  // Alta: se exige todo lo necesario para crear un registro válido.
  private async analizarAlta(
    v: Record<string, string>,
    titulo: (campo: string) => string,
    curp: string,
    adscripcion: SalidaFila,
    padron: Padron,
    errores: string[],
    omitir: Set<string>,
    tipoMovimientoId: number | null,
    fechaDeclaracion: string | null,
  ): Promise<CrearServidorDto | null> {
    for (const columna of REQUERIDAS_ALTA) {
      if (v[columna] === '') {
        errores.push(`Falta el dato «${titulo(columna)}»`);
        omitir.add(propiedadDe(columna));
      }
    }

    // La dependencia debe encontrarse (exacta o aproximada); sin ella no hay alta.
    if (adscripcion.dependencia === 'sin_dato') {
      errores.push(`Falta el dato «${titulo('dependencia_id')}»`);
    } else if (adscripcion.dependencia === 'no_encontrada') {
      errores.push(
        `No se encontró la dependencia «${adscripcion.textoDependencia}»`,
      );
    }
    if (adscripcion.dependencia !== 'resuelta') {
      omitir.add('tipoDependenciaId');
    }

    const fecha = (columna: string, etiqueta: string): string | undefined => {
      if (v[columna] === '') return undefined;
      const f = parsearFechaFlexible(v[columna]);
      if (!f) {
        errores.push(`${etiqueta} no es válida (usa dd/mm/aaaa)`);
        omitir.add(propiedadDe(columna));
        return undefined;
      }
      return f;
    };
    const fechaInicio = fecha('fecha_inicio', 'La fecha de inicio');

    let honorarios: number | undefined;
    if (v.honorarios !== '') {
      const clave = v.honorarios
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .trim()
        .toUpperCase();
      if (clave === '1' || clave === 'SI') honorarios = 1;
      else if (clave === '2' || clave === 'NO') honorarios = 2;
      else {
        errores.push('Honorarios debe ser 1, 2, SI o NO');
        omitir.add('honorarios');
      }
    }

    // ISSEMYM: se acepta de 1 a 7 dígitos tal cual (la base ya tiene claves de 5 y 6 dígitos).
    const issemym = vacioANulo(v.cve_issemym ?? '');
    if (issemym !== null && !/^\d{1,7}$/.test(issemym)) {
      errores.push('La clave ISSEMYM debe tener hasta 7 dígitos');
      omitir.add('cveIssemym');
    }

    const plano = {
      nombre: v.nombre,
      primerApellido: v.primer_apellido,
      segundoApellido: vacioANulo(v.segundo_apellido ?? ''),
      curp,
      rfc: v.rfc,
      homoclave: v.homoclave,
      fechaInicio,
      cargo: v.cargo,
      nivelCargo: v.nivel_cargo,
      cveIssemym: issemym,
      tipoDependenciaId: adscripcion.dependenciaId ?? undefined,
      tipoDireccionId: adscripcion.direccionId,
      tipoDepartamentoId: adscripcion.departamentoId,
      honorarios,
      tipoMovimientoId: tipoMovimientoId ?? undefined,
      fechaDeclaracion: fechaDeclaracion ?? undefined,
    };
    const dto = plainToInstance(CrearServidorDto, plano);
    const fallas = await validate(dto, { whitelist: true });
    for (const falla of fallas) {
      if (omitir.has(falla.property)) continue;
      const columna = titulo(COLUMNA_DE[falla.property] ?? falla.property);
      for (const mensaje of Object.values(falla.constraints ?? {})) {
        const texto = traducir(mensaje).replace(
          new RegExp(`\\b${falla.property}\\b`, 'g'),
          columna,
        );
        if (!errores.includes(texto)) errores.push(texto);
      }
    }

    // La CURP debe cuadrar con el nombre y los apellidos (solo para personas nuevas).
    if (curp.length === 18 && v.nombre !== '' && v.primer_apellido !== '') {
      const r = validarCurpContraDatos({
        curp,
        nombre: v.nombre,
        primerApellido: v.primer_apellido,
        segundoApellido: vacioANulo(v.segundo_apellido ?? ''),
      });
      if (!r.ok) {
        for (const d of r.diferencias) {
          if (!errores.includes(d)) errores.push(d);
        }
      }
    }

    // La CURP es nueva, pero el RFC y la homoclave ya son de otra persona.
    if (v.rfc !== '' && v.homoclave !== '') {
      const dueno = padron.porRfc.get(llaveRfc(v.rfc, v.homoclave));
      if (dueno) errores.push(mensajeConflictoRfc(dueno));
    }

    if (errores.length === 0) {
      await this.validarAltaEnBd(dto, errores);
    }
    return errores.length === 0 ? dto : null;
  }

  // Reglas del catálogo (adscripción, honorarios, tipo de movimiento).
  private async validarAltaEnBd(
    dto: CrearServidorDto,
    errores: string[],
  ): Promise<void> {
    try {
      await this.servidoresService.validarAlta(dto);
    } catch (error) {
      const mensaje = mensajeDe(error);
      if (!mensaje) throw error;
      errores.push(mensaje);
    }
  }
}

const TIPOS_POR_NOMBRE: Record<string, number> = {
  INICIAL: 1,
  INGRESO: 1,
  'INICIAL INGRESO': 1,
  ALTA: 1,
  REINGRESO: 2,
  'INICIAL REINGRESO': 2,
  MODIFICACION: 3,
  CONCLUSION: 4,
  BAJA: 4,
};

// El tipo de movimiento puede venir como número o por nombre (sin importar acentos ni mayúsculas).
export function tipoDeMovimiento(
  texto: string,
): { id: number; error?: undefined } | { id: null; error: string } {
  const clave = normalizarTitulo(texto);
  const n = /^\d+$/.test(clave)
    ? Number(clave)
    : (TIPOS_POR_NOMBRE[clave] ?? 0);
  if (n === TIPO_MOV_INTERESES || clave === 'INTERESES') {
    return {
      id: null,
      error: 'El tipo de movimiento «Intereses» no se puede cargar por archivo',
    };
  }
  if (n < 1) {
    return {
      id: null,
      error: `El tipo de movimiento «${texto}» no es válido: usa Ingreso, Reingreso, Modificación o Conclusión (o 1, 2, 3, 4)`,
    };
  }
  return { id: n };
}

function planDesdeAlta(dto: CrearServidorDto): PlanMovimiento {
  return {
    cargo: dto.cargo ?? null,
    nivelCargo: dto.nivelCargo ?? null,
    cveIssemym: dto.cveIssemym ?? null,
    dependenciaId: dto.tipoDependenciaId ?? null,
    direccionId: dto.tipoDireccionId ?? null,
    departamentoId: dto.tipoDepartamentoId ?? null,
  };
}

function mensajeConflictoRfc(dueno: ServidorPublico): string {
  return `La CURP no está en el padrón, pero el RFC y la homoclave ya pertenecen a otro servidor público (${nombreDelServidor(dueno)}, CURP ${dueno.curp ?? 'sin CURP'}); revisa la CURP del archivo`;
}

function nombreDelArchivo(v: Record<string, string>): string | null {
  return (
    [v.nombre, v.primer_apellido, v.segundo_apellido]
      .filter(Boolean)
      .join(' ')
      .toUpperCase() || null
  );
}

function nombreDelServidor(s: ServidorPublico): string {
  return [s.nombre, s.primerApellido, s.segundoApellido]
    .filter(Boolean)
    .join(' ')
    .toUpperCase();
}

function numeroONulo(n: number | string | null | undefined): number | null {
  return n === null || n === undefined || n === '' ? null : Number(n);
}

// Lo que se alcanzó a leer de un renglón con errores: la adscripción resuelta o,
// si no se resolvió, el texto del archivo; tipo y fecha si se pudieron leer.
function datosParciales(
  v: Record<string, string>,
  ads: SalidaFila,
  fila: FilaServidorAnalizada,
  c: Catalogos,
): DatosFila {
  const nombreDe = (
    lista: { id: number; nombre: string }[],
    id: number | null,
    texto: string,
  ) =>
    id === null
      ? texto || null
      : (lista.find((x) => x.id === id)?.nombre.trim() ?? String(id));
  return {
    cargo: v.cargo ? v.cargo.toUpperCase() : null,
    nivelCargo: v.nivel_cargo ? v.nivel_cargo.trim().toUpperCase() : null,
    dependencia: nombreDe(
      c.dependencias,
      ads.dependenciaId,
      v.dependencia || ads.textoDependencia,
    ),
    direccion: nombreDe(c.direcciones, ads.direccionId, v.direccion),
    departamento: nombreDe(c.departamentos, ads.departamentoId, v.departamento),
    tipoMovimiento:
      fila.tipoMovimientoId === null
        ? null
        : (NOMBRE_TIPO_MOVIMIENTO[fila.tipoMovimientoId] ??
          String(fila.tipoMovimientoId)),
    fechaMovimiento: fila.fechaDeclaracion,
  };
}

function datosDe(
  cargo: string,
  nivelCargo: string,
  ads: {
    dependenciaId: number | null;
    direccionId: number | null;
    departamentoId: number | null;
  },
  tipoMovimientoId: number,
  fechaMovimiento: string,
  c: Catalogos,
): DatosFila {
  const nombreDe = (
    lista: { id: number; nombre: string }[],
    id: number | null,
  ) =>
    id === null
      ? null
      : (lista.find((x) => x.id === id)?.nombre.trim() ?? String(id));
  return {
    cargo,
    nivelCargo: nivelCargo.trim(),
    dependencia: nombreDe(c.dependencias, ads.dependenciaId),
    direccion: nombreDe(c.direcciones, ads.direccionId),
    departamento: nombreDe(c.departamentos, ads.departamentoId),
    tipoMovimiento:
      NOMBRE_TIPO_MOVIMIENTO[tipoMovimientoId] ?? String(tipoMovimientoId),
    fechaMovimiento,
  };
}

function propiedadDe(columna: string): string {
  return (
    Object.entries(COLUMNA_DE).find(([, c]) => c === columna)?.[0] ?? columna
  );
}
