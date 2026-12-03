import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { respuestaExcel } from '../documentos/respuestas';
import { ROL_ADMINISTRADOR } from '../roles/roles.constants';
import { MovimientosUsuariosService } from './movimientos-usuarios.service';
import {
  FiltrosAuditoriaDto,
  ListarAuditoriaDto,
} from './dto/movimientos-usuarios.dto';

@Controller('movimientos-usuarios')
@UseGuards(JwtAuthGuard, RolesGuard)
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
      'movimientos-de-usuarios.xlsx',
    );
  }
}
