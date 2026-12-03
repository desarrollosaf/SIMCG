import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { Mayusculas, Recortar } from '../../servidores/dto/normalizar';

// Los campos de multipart/form-data llegan como texto; vacío = no enviado.
const NumeroOpcional = () =>
  Transform(({ value }: { value: unknown }) =>
    value === '' || value === null || value === undefined
      ? undefined
      : Number(value),
  );

export const MAX_ENCABEZADO = 150;
export const MAX_MENSAJE = 5000;

/** Filtros que deciden a quién le llega la notificación. */
export class DestinatariosDto {
  @NumeroOpcional()
  @IsInt({ message: 'Selecciona la dependencia' })
  @Min(1, { message: 'Selecciona la dependencia' })
  dependencia!: number;

  @IsOptional()
  @NumeroOpcional()
  @IsInt({ message: 'La dirección no es válida' })
  @Min(1, { message: 'La dirección no es válida' })
  direccion?: number;
}

export class EnviarNotificacionDto extends DestinatariosDto {
  @Mayusculas()
  @IsString({ message: 'El encabezado es obligatorio' })
  @IsNotEmpty({ message: 'El encabezado es obligatorio' })
  @MaxLength(MAX_ENCABEZADO, {
    message: `El encabezado no puede pasar de ${MAX_ENCABEZADO} caracteres`,
  })
  encabezado!: string;

  @Recortar()
  @IsString({ message: 'El mensaje es obligatorio' })
  @IsNotEmpty({ message: 'El mensaje es obligatorio' })
  @MaxLength(MAX_MENSAJE, {
    message: `El mensaje no puede pasar de ${MAX_MENSAJE} caracteres`,
  })
  mensaje!: string;
}
