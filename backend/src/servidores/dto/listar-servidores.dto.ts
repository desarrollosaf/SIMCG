import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Min } from 'class-validator';
import { PaginacionBuscarDto } from '../../common/dto/paginacion.dto';

export class ListarServidoresDto extends PaginacionBuscarDto {
  @IsOptional()
  @IsIn(['nombre', 'curp', 'dependencia'])
  ordenar?: 'nombre' | 'curp' | 'dependencia' = 'nombre';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  direccion?: 'asc' | 'desc' = 'asc';

  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  dependenciaId?: number;
}
