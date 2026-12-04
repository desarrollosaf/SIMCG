import { IsIn } from 'class-validator';
import { EsCurp } from '../../common/validadores/curp';
import { ROLES_SIMCG } from '../../roles/roles.constants';
import type { RolSimcg } from '../../roles/roles.constants';

// Solo la CURP identifica al servidor público: es única en SIMCG.
export class AccesoDto {
  @EsCurp()
  curp!: string;

  @IsIn(ROLES_SIMCG, { message: 'El rol no es válido' })
  rol!: RolSimcg;
}
