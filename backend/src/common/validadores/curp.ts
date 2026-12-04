import { applyDecorators } from '@nestjs/common';
import { IsString, Length, Matches } from 'class-validator';
import { Mayusculas } from '../dto/normalizar';

export const REGEX_CURP = /^[A-Z]{4}\d{6}[HMX][A-Z]{5}[A-Z\d]\d$/;

// CURP en mayúsculas, de 18 caracteres y con formato válido.
export const EsCurp = () =>
  applyDecorators(
    Mayusculas(),
    IsString(),
    Length(18, 18, { message: 'La CURP debe tener 18 caracteres' }),
    Matches(REGEX_CURP, { message: 'La CURP no tiene un formato válido' }),
  );
