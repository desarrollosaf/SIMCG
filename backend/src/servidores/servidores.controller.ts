import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtPayload } from '../auth/guards/jwt-auth.guard';
import { Autenticado } from '../common/autenticado';
import { Roles } from '../auth/decorators/roles.decorator';
import { ROLES_REPORTES } from '../common/roles-pantallas';
import { ROLES_SIMCG } from '../roles/roles.constants';
import { ActualizarServidorDto } from './dto/actualizar-servidor.dto';
import { CrearMovimientoDto } from './dto/crear-movimiento.dto';
import { CrearServidorDto } from './dto/crear-servidor.dto';
import { ObligadoDto } from './dto/obligado.dto';
import { ListarServidoresDto } from './dto/listar-servidores.dto';
import { VerificarCurpDto } from './dto/verificar-curp.dto';
import { VersionLargaDto } from './dto/version-larga.dto';
import { MovimientosService } from './movimientos.service';
import { ServidoresService } from './servidores.service';

// Como el sistema viejo: todos los roles del padrón dan de alta, editan y
// cambian el obligado; Estadistica (permiso No_edit) no registra movimientos.
const ESCRITURA = ROLES_SIMCG;
const MOVIMIENTOS = ROLES_SIMCG.filter((rol) => rol !== 'Estadistica');

const actorId = (req: Request) => (req['user'] as JwtPayload).sub;

@Controller('servidores')
@Autenticado()
@Roles(...ROLES_SIMCG)
export class ServidoresController {
  constructor(
    private readonly servidoresService: ServidoresService,
    private readonly movimientosService: MovimientosService,
  ) {}

  @Get()
  listar(@Query() query: ListarServidoresDto) {
    return this.servidoresService.listar(query);
  }

  // Antes de ':id' para que no se confunda con un identificador.
  @Get('verificar-curp')
  @Roles(...ESCRITURA)
  verificarCurp(@Query() query: VerificarCurpDto) {
    return this.servidoresService.verificarCurp(query.curp);
  }

  @Get(':id')
  detalle(@Param('id', ParseIntPipe) id: number) {
    return this.servidoresService.detalle(id);
  }

  @Post()
  @Roles(...ESCRITURA)
  crear(@Body() dto: CrearServidorDto, @Req() req: Request) {
    return this.servidoresService.crear(dto, actorId(req));
  }

  @Put(':id')
  @Roles(...ESCRITURA)
  actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ActualizarServidorDto,
    @Req() req: Request,
  ) {
    return this.servidoresService.actualizar(id, dto, actorId(req));
  }

  @Patch(':id/version-larga')
  @Roles(...ESCRITURA)
  versionLarga(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: VersionLargaDto,
    @Req() req: Request,
  ) {
    return this.servidoresService.cambiarVersionLarga(
      id,
      dto.presenta,
      actorId(req),
    );
  }

  @Get(':id/movimientos')
  historial(@Param('id', ParseIntPipe) id: number) {
    return this.movimientosService.historial(id);
  }

  @Get(':id/movimientos/permitidos')
  permitidos(@Param('id', ParseIntPipe) id: number) {
    return this.movimientosService.permitidos(id);
  }

  @Post(':id/movimientos')
  @Roles(...MOVIMIENTOS)
  crearMovimiento(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CrearMovimientoDto,
    @Req() req: Request,
  ) {
    return this.movimientosService.crear(
      id,
      dto.tipoMovimientoId,
      actorId(req),
    );
  }

  @Patch(':servidorId/movimientos/:id/obligado')
  @Roles(...ESCRITURA)
  obligado(
    @Param('servidorId', ParseIntPipe) servidorId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ObligadoDto,
    @Req() req: Request,
  ) {
    return this.movimientosService.cambiarObligado(
      servidorId,
      id,
      dto.obligado,
      dto.motivoNoObligadoId,
      actorId(req),
    );
  }

  // Igual que el sistema viejo: solo Administrador y Consulta eliminan movimientos.
  @Delete(':servidorId/movimientos/:id')
  @Roles(...ROLES_REPORTES)
  eliminarMovimiento(
    @Param('servidorId', ParseIntPipe) servidorId: number,
    @Param('id', ParseIntPipe) id: number,
    @Req() req: Request,
  ) {
    return this.movimientosService.eliminar(servidorId, id, actorId(req));
  }
}
