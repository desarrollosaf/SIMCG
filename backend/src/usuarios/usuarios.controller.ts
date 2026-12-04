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
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtPayload } from '../auth/guards/jwt-auth.guard';
import { Autenticado } from '../common/autenticado';
import { Roles } from '../auth/decorators/roles.decorator';
import { respuestaPdf } from '../documentos/respuestas';
import { ROL_ADMINISTRADOR } from '../roles/roles.constants';
import { AccesoDto } from './dto/acceso.dto';
import { VerificarCurpDto } from '../servidores/dto/verificar-curp.dto';
import { UsuariosService } from './usuarios.service';

@Controller('usuarios')
@Autenticado()
@Roles(ROL_ADMINISTRADOR)
export class UsuariosController {
  constructor(private readonly usuariosService: UsuariosService) {}

  @Get()
  listar() {
    return this.usuariosService.listar();
  }

  @Get('candidato')
  candidato(@Query() dto: VerificarCurpDto, @Req() req: Request) {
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
