import { applyDecorators } from '@nestjs/common';
import {
  IsIn,
  Matches,
  IsInt,
  IsNotEmpty,
  IsString,
  Min,
  MaxLength,
  ValidateBy,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { Recortar } from '../../common/dto/normalizar';
import { existeEnCalendario } from '../../common/fechas';

const FECHA = /^\d{4}-\d{2}-\d{2}$/;

// Fecha 'YYYY-MM-DD' que existe en el calendario (rechaza 2026-02-31).
const FechaReal = (opciones?: ValidationOptions) =>
  ValidateBy(
    {
      name: 'fechaReal',
      validator: {
        validate: (valor: unknown) => {
          if (typeof valor !== 'string' || !FECHA.test(valor)) return false;
          const [a, m, d] = valor.split('-').map(Number);
          return existeEnCalendario(a, m, d);
        },
      },
    },
    opciones,
  );

// La fecha del campo no puede ser anterior a la de otro campo del mismo objeto.
const NoAnteriorA = (otro: string, opciones?: ValidationOptions) =>
  ValidateBy(
    {
      name: 'noAnteriorA',
      validator: {
        validate: (valor: unknown, args?: ValidationArguments) => {
          const inicio = (args?.object as Record<string, unknown>)[otro];
          // Si alguna fecha es inválida, ya la reporta FechaReal.
          if (typeof valor !== 'string' || typeof inicio !== 'string') {
            return true;
          }
          return !FECHA.test(valor) || !FECHA.test(inicio) || valor >= inicio;
        },
      },
    },
    opciones,
  );

const FechaInicio = () =>
  applyDecorators(
    Recortar(),
    FechaReal({ message: 'La fecha de inicio no es válida' }),
  );

const FechaFin = () =>
  applyDecorators(
    Recortar(),
    FechaReal({ message: 'La fecha de término no es válida' }),
  );

export class RangoFechasDto {
  @FechaInicio()
  fecha_inicio!: string;

  @FechaFin()
  fecha_fin!: string;
}

/** Rango de fechas donde la de término no puede ser anterior a la de inicio. */
export class RangoFechasOrdenadoDto {
  @FechaInicio()
  fecha_inicio!: string;

  @FechaFin()
  @NoAnteriorA('fecha_inicio', {
    message: 'La fecha de término no puede ser anterior a la de inicio',
  })
  fecha_fin!: string;
}

export const TIPOS_REPORTE_CORREO = ['PREVENTIVO', 'REMISION'] as const;
export type TipoReporteCorreo = (typeof TIPOS_REPORTE_CORREO)[number];

export class ReporteCorreoDto extends RangoFechasDto {
  @IsIn(TIPOS_REPORTE_CORREO, {
    message: 'El tipo debe ser PREVENTIVO o REMISION',
  })
  tipo!: TipoReporteCorreo;
}

export class IdDeclaracionDto {
  @Type(() => Number)
  @IsInt({ message: 'La declaración no es válida' })
  @Min(1, { message: 'La declaración no es válida' })
  declaracionId!: number;
}

export class OficioPreventivoDto extends IdDeclaracionDto {
  @Recortar()
  @IsString()
  @IsNotEmpty({ message: 'El oficio consecutivo es obligatorio' })
  @MaxLength(100)
  folio!: string;

  @Recortar()
  @FechaReal({ message: 'La fecha del oficio no es válida' })
  fechaOficio!: string;
}

export class OficioOmisoDto extends OficioPreventivoDto {
  @Recortar()
  @IsString()
  @IsNotEmpty({ message: 'El oficio de la DADP es obligatorio' })
  @MaxLength(150)
  folioDadp!: string;

  @Recortar()
  @FechaReal({ message: 'La fecha del padrón no es válida' })
  fechaPadron!: string;

  @Recortar()
  @IsString()
  @IsNotEmpty({ message: 'La documentación soporte es obligatoria' })
  @MaxLength(5000)
  soporte!: string;
}

// Id de dependencia (entero positivo) o TODAS.
const DependenciaOTodas = () =>
  applyDecorators(
    Recortar(),
    MaxLength(10),
    Matches(/^(TODAS|[1-9]\d*)$/, {
      message: 'Selecciona una dependencia válida o TODAS',
    }),
  );

/** Valor de «dependencia» que pide todas las dependencias. */
export const TODAS_LAS_DEPENDENCIAS = 'TODAS';

/** Id de la dependencia pedida; null cuando se piden todas. */
export const aDependenciaId = (dependencia: string): number | null =>
  dependencia === TODAS_LAS_DEPENDENCIAS ? null : Number(dependencia);

// Movimientos que se pueden reportar (sin 5 = intereses).
export const TIPOS_MOVIMIENTO_REPORTE = [1, 2, 3, 4];

// Convierte '3' en 3 y deja cualquier otra cosa tal cual para que IsIn la rechace.
const aEntero = ({ value }: { value: unknown }) =>
  typeof value === 'string' && /^\d+$/.test(value.trim())
    ? Number(value.trim())
    : value;

/** Rango de fechas de las estadísticas: la de término no puede ser anterior a la de inicio. */
export class EstadisticasDto extends RangoFechasOrdenadoDto {}

export class ReporteNoObligadosDto extends RangoFechasOrdenadoDto {
  @DependenciaOTodas()
  dependencia!: string;

  @Transform(aEntero)
  @IsIn(TIPOS_MOVIMIENTO_REPORTE, {
    message: 'El tipo de movimiento no es válido',
  })
  tipo_movimiento_id!: number;
}

/** Valor de «movimiento» que pide los cuatro movimientos a la vez. */
export const TODOS_LOS_MOVIMIENTOS = 'TODOS';

export const MENSAJE_TODAS_Y_TODOS =
  'Seleccionar tipo de movimiento para todas las dependencias.';

// Con todas las dependencias no se permite pedir todos los movimientos.
const NoTodosConTodas = (opciones?: ValidationOptions) =>
  ValidateBy(
    {
      name: 'noTodosConTodas',
      validator: {
        validate: (valor: unknown, args?: ValidationArguments) =>
          !(
            valor === TODOS_LOS_MOVIMIENTOS &&
            (args?.object as Record<string, unknown>)['dependencia'] ===
              TODAS_LAS_DEPENDENCIAS
          ),
      },
    },
    opciones,
  );

/** Consulta de «Situación de dependencias». */
export class ReporteDependenciasDto extends RangoFechasOrdenadoDto {
  @DependenciaOTodas()
  dependencia!: string;

  @Recortar()
  @Matches(/^(TODOS|[1-4])$/, {
    message: 'El tipo de movimiento no es válido',
  })
  @NoTodosConTodas({ message: MENSAJE_TODAS_Y_TODOS })
  movimiento!: string;
}

export class ReporteGeneralDto extends ReporteNoObligadosDto {
  @Transform(aEntero)
  @IsIn([0, 1], {
    message: 'Indica si el reporte es de enviados o no enviados',
  })
  enviados!: number;
}

/** Cuerpo del PDF individual por servidor público. */
export class SituacionServidorPdfDto {
  @Recortar()
  @IsString({ message: 'La documentación soporte es obligatoria' })
  @IsNotEmpty({ message: 'La documentación soporte es obligatoria' })
  @MaxLength(5000, {
    message: 'La documentación soporte admite hasta 5000 caracteres',
  })
  observaciones!: string;
}
