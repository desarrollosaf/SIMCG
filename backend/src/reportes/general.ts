import { mayusculas } from '../common/texto';
import { ColumnaExcel } from '../documentos/excel.service';
import { ServidorPublico } from '../database/models/servidor-publico.model';
import { estadoObligado } from '../servidores/movimientos.reglas';

// Excel de 18 columnas del reporte general (general.blade.php del sistema
// viejo). Lo comparten el reporte general, no obligados, estadísticas y fiscal.

export const TIPO_DECLARACION_SIMPLIFICADA = 'DECLARACION SIMPLIFICADA';
export const TIPO_DECLARACION_COMPLETA = 'DECLARACION COMPLETA';

export const COLUMNAS_GENERAL: ColumnaExcel[] = [
  { encabezado: 'NOMBRE', campo: 'nombre', ancho: 22 },
  { encabezado: 'APELLIDO PATERNO', campo: 'primerApellido', ancho: 20 },
  { encabezado: 'APELLIDO MATERNO', campo: 'segundoApellido', ancho: 20 },
  { encabezado: 'CURP', campo: 'curp', ancho: 22 },
  { encabezado: 'RFC', campo: 'rfc', ancho: 18 },
  { encabezado: 'CARGO', campo: 'cargo', ancho: 30 },
  { encabezado: 'DEPENDENCIA', campo: 'dependencia', ancho: 36 },
  { encabezado: 'DIRECCION', campo: 'direccion', ancho: 36 },
  { encabezado: 'DEPARTAMENTO', campo: 'departamento', ancho: 36 },
  { encabezado: 'NIVEL CARGO', campo: 'nivelCargo', ancho: 12 },
  { encabezado: 'CORREO', campo: 'correo', ancho: 30 },
  { encabezado: 'TELEFONO', campo: 'telefono', ancho: 16 },
  { encabezado: 'T. DE MOVIMIENTO', campo: 'tipoMovimiento', ancho: 22 },
  { encabezado: 'F. DE MOVIMIENTO', campo: 'fechaDeclaracion', ancho: 16 },
  { encabezado: 'TIPO DECLARACION', campo: 'tipoDeclaracion', ancho: 28 },
  { encabezado: 'ENVÍO', campo: 'envio', ancho: 24 },
  { encabezado: 'ESTADO DEL SP', campo: 'estadoSp', ancho: 16 },
  { encabezado: 'ESTATUS', campo: 'estatus', ancho: 22 },
];

/** Columnas del Excel general, en orden. */
export const columnasGeneral = (): ColumnaExcel[] => COLUMNAS_GENERAL;

/** Columnas del Excel general que corresponden a los campos dados, en ese orden. */
export function columnasGeneralDe(campos: string[]): ColumnaExcel[] {
  return campos.map((campo) => {
    const columna = COLUMNAS_GENERAL.find((c) => c.campo === campo);
    if (!columna) throw new Error(`Columna desconocida: ${campo}`);
    return columna;
  });
}

/** Texto de la columna «Envío»: fecha de envío o SIN ENVIO. */
export function envioTexto(fechaEnvio: string | null): string {
  return fechaEnvio ? `ENVIADA EL: ${fechaEnvio}` : 'SIN ENVIO';
}

/**
 * Simplificada: niveles menores a 25 y 44 a 45; del resto, quien presenta
 * versión larga (el viejo la llama también SIMPLIFICADA). Si el nivel no
 * empieza con número, solo decide presenta_version_larga.
 */
export function tipoDeclaracion(
  nivelCargo: string | null | undefined,
  presentaVersionLarga: boolean,
): string {
  const nivel = Number.parseInt((nivelCargo ?? '').trim().slice(0, 2), 10);
  if (!Number.isNaN(nivel) && (nivel < 25 || (nivel >= 44 && nivel < 46))) {
    return TIPO_DECLARACION_SIMPLIFICADA;
  }
  return presentaVersionLarga
    ? TIPO_DECLARACION_SIMPLIFICADA
    : TIPO_DECLARACION_COMPLETA;
}

export interface DeclaracionGeneral {
  tipoMovimientoId: number;
  fechaDeclaracion: string;
  fechaEnvio: string | null;
  obligado: boolean;
  telefonoPersonal: string | null;
}

/** Una fila de las 18 columnas; los campos de texto van en mayúsculas. */
export function filaGeneral(
  servidor: ServidorPublico,
  declaracion: DeclaracionGeneral,
  tipoMovimiento: string,
  estatus: string,
): Record<string, unknown> {
  const telefono = declaracion.telefonoPersonal?.trim();
  return {
    nombre: mayusculas(servidor.nombre),
    primerApellido: mayusculas(servidor.primerApellido),
    segundoApellido: mayusculas(servidor.segundoApellido),
    curp: mayusculas(servidor.curp),
    rfc: mayusculas(`${servidor.rfc ?? ''}${servidor.homoclave ?? ''}`),
    cargo: mayusculas(servidor.cargo),
    dependencia: mayusculas(servidor.dependencia?.nombre),
    direccion: mayusculas(servidor.direccion?.nombre),
    departamento: mayusculas(servidor.departamento?.nombre),
    nivelCargo: (servidor.nivelCargo ?? '').trim(),
    correo: servidor.usuario?.email || 'Sin Correo',
    telefono: telefono || 'Sin telefono',
    tipoMovimiento,
    fechaDeclaracion: declaracion.fechaDeclaracion,
    tipoDeclaracion: tipoDeclaracion(
      servidor.nivelCargo,
      !!servidor.presentaVersionLarga,
    ),
    envio: envioTexto(declaracion.fechaEnvio),
    estadoSp: estadoObligado(declaracion.obligado, null),
    estatus,
  };
}

/**
 * Ordena las filas del Excel alfabéticamente por nombre del servidor público
 * (nombre, primer y segundo apellido). La comparación ignora acentos y
 * mayúsculas; el orden es estable, así que las filas de un mismo servidor
 * conservan su orden original.
 */
export function ordenarPorNombre<T extends Record<string, unknown>>(
  filas: T[],
): T[] {
  const texto = (valor: unknown): string =>
    typeof valor === 'string' ? valor : '';
  return [...filas].sort(
    (a, b) =>
      texto(a.nombre).localeCompare(texto(b.nombre), 'es', {
        sensitivity: 'base',
      }) ||
      texto(a.primerApellido).localeCompare(texto(b.primerApellido), 'es', {
        sensitivity: 'base',
      }) ||
      texto(a.segundoApellido).localeCompare(texto(b.segundoApellido), 'es', {
        sensitivity: 'base',
      }),
  );
}
