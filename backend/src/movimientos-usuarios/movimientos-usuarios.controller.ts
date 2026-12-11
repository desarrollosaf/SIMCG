import { Controller, Get, Query } from '@nestjs/common';
import { Autenticado } from '../common/autenticado';
import { Roles } from '../auth/decorators/roles.decorator';
import { nombreExcel, respuestaExcel } from '../documentos/respuestas';
import { ROL_ADMINISTRADOR } from '../roles/roles.constants';
import { MovimientosUsuariosService } from './movimientos-usuarios.service';
import {
  FiltrosAuditoriaDto,
  ListarAuditoriaDto,
} from './dto/movimientos-usuarios.dto';

@Controller('movimientos-usuarios')
@Autenticado()
@Roles(ROL_ADMINISTRADOR)
export class MovimientosUsuariosController {
  constructor(
    private readonly movimientosUsuariosService: MovimientosUsuariosService,
  ) {}

  @Get()
  listar(@Query() dto: ListarAuditoriaDto) {
    return this.movimientosUsuariosService.listar(dto);
  }

  @Get('usuarios')
  usuarios() {
    return this.movimientosUsuariosService.usuarios();
  }

  @Get('excel')
  async excel(@Query() dto: FiltrosAuditoriaDto) {
    return respuestaExcel(
      await this.movimientosUsuariosService.excel(dto),
      nombreExcel('movimientos-de-usuarios'),
    );
  }
}
