import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Max,
  Min,
} from 'class-validator';
import { Recortar } from '../../servidores/dto/normalizar';
import { NOMBRES_ACCION_FILTRO } from '../../auditoria/tipos';
import type { AccionFiltro } from '../../auditoria/tipos';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Filtros de la bitácora (los comparte el listado y la exportación a Excel). */
export class FiltrosAuditoriaDto {
  @Recortar()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  buscar?: string;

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
  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(0)
  inicio?: number = 0;

  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limite?: number = 10;
}
