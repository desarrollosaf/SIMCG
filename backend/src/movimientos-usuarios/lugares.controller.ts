import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ROL_ADMINISTRADOR } from '../roles/roles.constants';
import { GuardarLugarIpDto } from './dto/lugar-ip.dto';
import { LugaresService } from './lugares.service';

@Controller('movimientos-usuarios/lugares')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(ROL_ADMINISTRADOR)
export class LugaresController {
  constructor(private readonly lugares: LugaresService) {}

  @Get()
  listar() {
    return this.lugares.listar();
  }

  @Post()
  crear(@Body() dto: GuardarLugarIpDto) {
    return this.lugares.crear(dto);
  }

  @Put(':id')
  actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: GuardarLugarIpDto,
  ) {
    return this.lugares.actualizar(id, dto);
  }

  @Delete(':id')
  eliminar(@Param('id', ParseIntPipe) id: number) {
    return this.lugares.eliminar(id);
  }
}
