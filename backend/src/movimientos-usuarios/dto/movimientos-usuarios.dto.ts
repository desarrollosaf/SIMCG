import { IsIn, IsOptional, Matches } from 'class-validator';
import { BuscarDto, Inicio, Limite } from '../../common/dto/paginacion.dto';
import { NOMBRES_ACCION_FILTRO } from '../../auditoria/tipos';
import type { AccionFiltro } from '../../auditoria/tipos';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Filtros de la bitácora (los comparte el listado y la exportación a Excel). */
export class FiltrosAuditoriaDto extends BuscarDto {
  /** Día inicial (YYYY-MM-DD), inclusive. */
  @IsOptional()
  @Matches(FECHA, { message: 'desde debe ser una fecha YYYY-MM-DD' })
  desde?: string;

  /** Día final (YYYY-MM-DD), inclusive. */
  @IsOptional()
  @Matches(FECHA, { message: 'hasta debe ser una fecha YYYY-MM-DD' })
  hasta?: string;

  /** Tipo de acción: cambios, altas, bajas, sesiones, accesos o documentos. */
  @IsOptional()
  @IsIn(NOMBRES_ACCION_FILTRO)
  accion?: AccionFiltro;
}

export class ListarAuditoriaDto extends FiltrosAuditoriaDto {
  @Inicio()
  inicio?: number = 0;

  @Limite()
  limite?: number = 10;
}
