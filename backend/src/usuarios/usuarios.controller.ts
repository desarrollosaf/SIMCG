import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard, JwtPayload } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { respuestaPdf } from '../documentos/respuestas';
import { ROL_ADMINISTRADOR } from '../roles/roles.constants';
import { AccesoDto } from './dto/acceso.dto';
import { CandidatoDto } from './dto/candidato.dto';
import { UsuariosService } from './usuarios.service';

@Controller('usuarios')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(ROL_ADMINISTRADOR)
export class UsuariosController {
  constructor(private readonly usuariosService: UsuariosService) {}

  @Get()
  listar() {
    return this.usuariosService.listar();
  }

  @Get('candidato')
  candidato(@Query() dto: CandidatoDto, @Req() req: Request) {
    const { sub } = req['user'] as JwtPayload;
    return this.usuariosService.candidato(dto.curp, sub);
  }

  @Post('acceso')
  @HttpCode(HttpStatus.OK)
  darAcceso(@Body() dto: AccesoDto, @Req() req: Request) {
    const { sub } = req['user'] as JwtPayload;
    return this.usuariosService.darAcceso(dto, sub);
  }

  @Get(':id/ficha')
  async ficha(@Param('id', ParseIntPipe) id: number) {
    const pdf = await this.usuariosService.fichaPdf(id);
    return respuestaPdf(pdf, 'ficha.pdf');
  }

  @Delete(':id')
  baja(@Param('id', ParseIntPipe) id: number, @Req() req: Request) {
    const { sub } = req['user'] as JwtPayload;
    return this.usuariosService.baja(id, sub);
  }
}
