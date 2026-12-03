// Estadísticas del sistema viejo (EstadisticasController::graficas) como
// funciones puras. «Presentaron» = declaración con fecha de envío.

import { TIPOS_MOVIMIENTO_REPORTE } from '../reportes/dto/reportes.dto';

/** Conteo agrupado que sale de la base: movimiento + obligado + enviado. */
export interface GrupoDeclaraciones {
  tipoMovimientoId: number;
  obligado: boolean;
  /** true = tiene fecha de envío. */
  enviado: boolean;
  total: number;
}

export interface ConteoEnvio {
  presentaron: number;
  noPresentaron: number;
  total: number;
}

export interface ConteoMovimiento extends ConteoEnvio {
  tipoMovimientoId: number;
}

export interface ConteoOficios {
  preventivo: number;
  omiso: number;
}

export interface Estadisticas {
  fechaInicio: string;
  fechaFin: string;
  /** Los cuatro movimientos reportables (1 a 4), siempre en ese orden. */
  movimientos: ConteoMovimiento[];
  /** Suma de los cuatro movimientos de servidores obligados. */
  totalObligados: number;
  noObligados: ConteoEnvio;
  oficios: ConteoOficios;
}

const vacio = (): ConteoEnvio => ({
  presentaron: 0,
  noPresentaron: 0,
  total: 0,
});

function sumar(destino: ConteoEnvio, grupo: GrupoDeclaraciones): void {
  if (grupo.enviado) destino.presentaron += grupo.total;
  else destino.noPresentaron += grupo.total;
  destino.total += grupo.total;
}

/**
 * Reparte los grupos en los cuatro movimientos de obligados y en no obligados.
 * Los movimientos fuera de 1 a 4 (intereses) se ignoran.
 */
export function armarEstadisticas(
  grupos: GrupoDeclaraciones[],
  oficios: ConteoOficios,
  fechaInicio: string,
  fechaFin: string,
): Estadisticas {
  const porMovimiento = new Map<number, ConteoMovimiento>(
    TIPOS_MOVIMIENTO_REPORTE.map((id) => [
      id,
      { tipoMovimientoId: id, ...vacio() },
    ]),
  );
  const noObligados = vacio();

  for (const grupo of grupos) {
    const movimiento = porMovimiento.get(Number(grupo.tipoMovimientoId));
    if (!movimiento) continue;
    if (grupo.obligado) sumar(movimiento, grupo);
    else sumar(noObligados, grupo);
  }

  const movimientos = [...porMovimiento.values()];
  return {
    fechaInicio,
    fechaFin,
    movimientos,
    totalObligados: movimientos.reduce((suma, m) => suma + m.total, 0),
    noObligados,
    oficios,
  };
}
