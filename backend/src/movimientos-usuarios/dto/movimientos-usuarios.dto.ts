import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { BuscarDto, Inicio, Limite } from '../../common/dto/paginacion.dto';
import { Recortar } from '../../common/dto/normalizar';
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

  /** Tipo de acción: cambios, altas, sesiones, accesos o documentos. */
  @IsOptional()
  @IsIn(NOMBRES_ACCION_FILTRO)
  accion?: AccionFiltro;

  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  usuarioId?: number;

  /** Servidor público afectado: nombre (todas las palabras) o CURP. */
  @Recortar()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  servidor?: string;
}

export class ListarAuditoriaDto extends FiltrosAuditoriaDto {
  @Inicio()
  inicio?: number = 0;

  @Limite()
  limite?: number = 10;
}
