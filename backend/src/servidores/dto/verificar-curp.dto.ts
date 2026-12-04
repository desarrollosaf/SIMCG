import { EsCurp } from '../../common/validadores/curp';

export class VerificarCurpDto {
  @EsCurp()
  curp!: string;
}
