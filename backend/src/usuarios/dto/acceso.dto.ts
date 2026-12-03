import { Transform } from 'class-transformer';
import { IsIn, IsString, Length, Matches } from 'class-validator';
import { ROLES_SIMCG } from '../../roles/roles.constants';
import type { RolSimcg } from '../../roles/roles.constants';

const normalizar = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

// Solo la CURP identifica al servidor público: es única en SIMCG.
export class AccesoDto {
  @Transform(normalizar)
  @IsString()
  @Length(18, 18, { message: 'La CURP debe tener 18 caracteres' })
  @Matches(/^[A-Z]{4}\d{6}[HMX][A-Z]{5}[A-Z\d]\d$/, {
    message: 'La CURP no tiene un formato válido',
  })
  curp!: string;

  @IsIn(ROLES_SIMCG, { message: 'El rol no es válido' })
  rol!: RolSimcg;
}
