import { Transform } from 'class-transformer';
import { IsString, Length, Matches } from 'class-validator';

export class CandidatoDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsString()
  @Length(18, 18, { message: 'La CURP debe tener 18 caracteres' })
  @Matches(/^[A-Z]{4}\d{6}[HMX][A-Z]{5}[A-Z\d]\d$/, {
    message: 'La CURP no tiene un formato válido',
  })
  curp!: string;
}
