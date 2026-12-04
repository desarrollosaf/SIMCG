import { applyDecorators } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Recortar } from './normalizar';

// Decoradores sueltos para los DTO que no pueden heredar de los de abajo.
export const Inicio = () =>
  applyDecorators(
    Type(() => Number),
    IsOptional(),
    IsInt(),
    Min(0),
  );

export const Limite = () =>
  applyDecorators(
    Type(() => Number),
    IsOptional(),
    IsInt(),
    Min(1),
    Max(100),
  );

export const Buscar = () =>
  applyDecorators(Recortar(), IsOptional(), IsString(), MaxLength(100));

export class PaginacionDto {
  @Inicio()
  inicio?: number = 0;

  @Limite()
  limite?: number = 10;
}

export class BuscarDto {
  @Buscar()
  buscar?: string;
}

export class PaginacionBuscarDto extends PaginacionDto {
  @Buscar()
  buscar?: string;
}
