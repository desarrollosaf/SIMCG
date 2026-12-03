import { IsString, MaxLength, MinLength, ValidateBy } from 'class-validator';
import { Recortar } from '../../servidores/dto/normalizar';
import { esIpOCidr } from '../lugar';

const EsIpOCidr = () =>
  ValidateBy({
    name: 'esIpOCidr',
    validator: {
      validate: (valor: unknown) =>
        typeof valor === 'string' && esIpOCidr(valor),
      defaultMessage: () =>
        'Escribe una IPv4 (187.190.1.10) o un rango CIDR (10.0.0.0/8)',
    },
  });

export class GuardarLugarIpDto {
  @Recortar()
  @IsString({ message: 'El nombre es obligatorio' })
  @MinLength(1, { message: 'El nombre es obligatorio' })
  @MaxLength(100, { message: 'El nombre no puede pasar de 100 caracteres' })
  nombre!: string;

  @Recortar()
  @IsString({ message: 'La IP o el rango es obligatorio' })
  @MaxLength(45)
  @EsIpOCidr()
  ipORango!: string;
}
