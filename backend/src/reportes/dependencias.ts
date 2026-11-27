/** Una declaración obligada, con solo lo que usa el conteo por dependencia. */
export interface DeclaracionConteo {
  id: number;
  servidorPublicoId: number;
  tipoMovimientoId: number;
  fechaDeclaracion: string;
  fechaEnvio: string | null;
}

export interface ConteoDependencia {
  enviado: number;
  sinEnvio: number;
}

const enRango = (fecha: string | null, inicio: string, fin: string): boolean =>
  fecha !== null && fecha >= inicio && fecha <= fin;

/**
 * Conteo de «Situación de dependencias» (PDFController::ReporteDependencia).
 * Recibe solo declaraciones obligadas de los movimientos pedidos y devuelve,
 * por dependencia y movimiento, cuántos servidores enviaron y cuántas
 * declaraciones siguen sin envío.
 *
 * - ENVIADO: servidores distintos con al menos una declaración de ese
 *   movimiento enviada dentro del rango. Con un solo movimiento es igual a
 *   quedarse con la primera enviada de cada servidor (como el viejo); con
 *   varios, cada movimiento se cuenta por separado, así una fila da lo mismo
 *   sola que dentro de «todos los movimientos» (el viejo contaba al servidor
 *   una sola vez entre todos y la fila cambiaba según lo que se pidiera).
 * - SIN ENVÍO: declaraciones sin fecha de envío cuya fecha de declaración cae en
 *   el rango (una no enviada no tiene fecha de envío por la cual filtrar).
 *
 * La clave del resultado es `dependenciaId:tipoMovimientoId`.
 */
export function contarPorDependencia(
  dependenciaDe: Map<number, number>,
  declaraciones: DeclaracionConteo[],
  fechaInicio: string,
  fechaFin: string,
): Map<string, ConteoDependencia> {
  const conteos = new Map<string, ConteoDependencia>();
  const conteo = (dependenciaId: number, tipoMovimientoId: number) => {
    const clave = `${dependenciaId}:${tipoMovimientoId}`;
    let c = conteos.get(clave);
    if (!c) {
      c = { enviado: 0, sinEnvio: 0 };
      conteos.set(clave, c);
    }
    return c;
  };

  const yaContado = new Set<string>();
  for (const d of declaraciones) {
    const servidorId = Number(d.servidorPublicoId);
    const dependenciaId = dependenciaDe.get(servidorId);
    if (dependenciaId === undefined) continue;
    const tipoMovimientoId = Number(d.tipoMovimientoId);
    if (d.fechaEnvio === null) {
      if (enRango(d.fechaDeclaracion, fechaInicio, fechaFin)) {
        conteo(dependenciaId, tipoMovimientoId).sinEnvio++;
      }
    } else if (enRango(d.fechaEnvio, fechaInicio, fechaFin)) {
      const clave = `${servidorId}:${tipoMovimientoId}`;
      if (yaContado.has(clave)) continue;
      yaContado.add(clave);
      conteo(dependenciaId, tipoMovimientoId).enviado++;
    }
  }
  return conteos;
}
