import { escaparHtml } from '../documentos/plantillas.service';
import { estadoObligado } from '../servidores/movimientos.reglas';

// PDF «Consulta Individual por Servidor Público» (GenerarReportes/ind.blade.php
// del sistema viejo): una fila por declaración del servidor, sin intereses.

export const NOMBRE_PDF_SITUACION = 'ServidorPublico.pdf';

export interface ServidorSituacion {
  nombre: string;
  primerApellido: string;
  segundoApellido: string | null;
  curp: string | null;
  /** Nombre de la dependencia, de la dirección y del departamento (null si no hay). */
  dependencia: string | null;
  direccion: string | null;
  departamento: string | null;
}

export interface DeclaracionSituacion {
  tipoMovimiento: string;
  fechaDeclaracion: string;
  obligado: boolean;
  /** Causa del motivo de no obligado (catálogo motivo_no_obligado). */
  causa: string | null;
  fechaEnvio: string | null;
  estatus: string;
}

/** Fila de la lista de servidores de la pantalla. */
export interface ServidorLista {
  id: number;
  nombre: string;
  primerApellido: string;
  segundoApellido: string | null;
  curp: string | null;
  dependencia: string;
  /** null = sin dirección registrada. */
  direccion: string | null;
  /** null = sin departamento registrado. */
  departamento: string | null;
}

const mayusculas = (valor: string | null | undefined): string =>
  (valor ?? '').toLocaleUpperCase('es-MX');

/** Nombre completo en mayúsculas, sin espacios dobles ni sobrantes. */
export function nombreCompletoMayusculas(s: ServidorSituacion): string {
  return [s.nombre, s.primerApellido, s.segundoApellido]
    .map((p) => mayusculas(p).trim())
    .filter(Boolean)
    .join(' ');
}

/** Dependencia, dirección y departamento en mayúsculas, uno por línea; omite los vacíos. */
export function lineasAdscripcion(s: ServidorSituacion): string[] {
  return [s.dependencia, s.direccion, s.departamento]
    .map((t) => mayusculas(t).trim())
    .filter(Boolean);
}

export function envioTexto(fechaEnvio: string | null): string {
  return fechaEnvio ? `ENVIADA EL: ${fechaEnvio}` : 'SIN ENVIO';
}

/** `<tr>` de una declaración, con todo el texto escapado. */
export function filaHtml(
  servidor: ServidorSituacion,
  d: DeclaracionSituacion,
): string {
  const curp = servidor.curp ? `<br />${escaparHtml(servidor.curp)}` : '';
  const adscripcion = lineasAdscripcion(servidor)
    .map(escaparHtml)
    .join('<br />');
  const celdas = [
    `${escaparHtml(nombreCompletoMayusculas(servidor))}${curp}`,
    adscripcion,
    escaparHtml(mayusculas(d.tipoMovimiento)),
    escaparHtml(d.fechaDeclaracion),
    escaparHtml(estadoObligado(d.obligado, d.causa)),
    escaparHtml(envioTexto(d.fechaEnvio)),
    escaparHtml(mayusculas(d.estatus)),
  ];
  return `<tr>${celdas.map((c) => `<td>${c}</td>`).join('')}</tr>`;
}

/** Filas del cuerpo de la tabla; sin declaraciones va una sola fila avisándolo. */
export function filasHtml(
  servidor: ServidorSituacion,
  declaraciones: DeclaracionSituacion[],
): string {
  if (declaraciones.length === 0) {
    return `<tr><td>${escaparHtml(nombreCompletoMayusculas(servidor))}</td><td colspan="6">SIN DECLARACIONES REGISTRADAS</td></tr>`;
  }
  return declaraciones.map((d) => filaHtml(servidor, d)).join('\n');
}
