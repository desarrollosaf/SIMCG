import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard, JwtPayload } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import {
  TIPO_CORREO_PREVENTIVO,
  TIPO_CORREO_REMISION,
} from '../database/models/envio-correo.model';
import { respuestaExcel, respuestaPdf } from '../documentos/respuestas';
import {
  OficioOmisoDto,
  OficioPreventivoDto,
  RangoFechasDto,
  ReporteCorreoDto,
} from '../reportes/dto/reportes.dto';
import { OficiosService } from '../reportes/oficios.service';
import { ReportesService } from '../reportes/reportes.service';
import { ROLES_DETECCION } from '../common/roles-pantallas';

const usuarioId = (req: Request) => (req['user'] as JwtPayload).sub;

/** Grupo «Detección» del menú: omisos, preventivos, oficios y correos. */
@Controller('deteccion')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...ROLES_DETECCION)
export class DeteccionController {
  constructor(
    private readonly reportes: ReportesService,
    private readonly oficios: OficiosService,
  ) {}

  @Get('omisos')
  @Roles(...ROLES_DETECCION)
  omisos(@Query() query: RangoFechasDto) {
    return this.reportes.omisos(query.fecha_inicio, query.fecha_fin);
  }

  @Get('preventivos')
  @Roles(...ROLES_DETECCION)
  preventivos() {
    return this.reportes.preventivos();
  }

  @Get('omisos/:declaracionId/oficio-previo')
  @Roles(...ROLES_DETECCION)
  oficioPrevioOmiso(@Param('declaracionId', ParseIntPipe) id: number) {
    return this.oficios.oficioPrevio(id, TIPO_CORREO_REMISION);
  }

  @Get('preventivos/:declaracionId/oficio-previo')
  @Roles(...ROLES_DETECCION)
  oficioPrevioPreventivo(@Param('declaracionId', ParseIntPipe) id: number) {
    return this.oficios.oficioPrevio(id, TIPO_CORREO_PREVENTIVO);
  }

  @Post('omisos/oficio')
  @Roles(...ROLES_DETECCION)
  async oficioOmiso(@Body() dto: OficioOmisoDto, @Req() req: Request) {
    const pdf = await this.oficios.generarRemision(dto, usuarioId(req));
    return respuestaPdf(pdf.buffer, pdf.nombre);
  }

  @Post('preventivos/oficio')
  @Roles(...ROLES_DETECCION)
  async oficioPreventivo(
    @Body() dto: OficioPreventivoDto,
    @Req() req: Request,
  ) {
    const pdf = await this.oficios.generarPreventivo(dto, usuarioId(req));
    return respuestaPdf(pdf.buffer, pdf.nombre);
  }

  /** Si los correos salen de verdad o se quedan en desarrollo (para avisar antes de enviar). */
  @Get('envios/modo')
  @Roles(...ROLES_DETECCION)
  modoEnvios() {
    return this.oficios.modoEnvios();
  }

  @Post('preventivos/:declaracionId/correo')
  @Roles(...ROLES_DETECCION)
  async correoPreventivo(
    @Param('declaracionId', ParseIntPipe) id: number,
    @Req() req: Request,
  ) {
    const { simulado, capturado } = await this.oficios.enviarCorreoPreventivo(
      id,
      usuarioId(req),
    );
    return { ok: true, simulado, capturado };
  }

  @Get('correos/excel')
  @Roles(...ROLES_DETECCION)
  async correosExcel(@Query() query: ReporteCorreoDto) {
    const buffer = await this.reportes.excelCorreos(
      query.tipo,
      query.fecha_inicio,
      query.fecha_fin,
    );
    return respuestaExcel(buffer, 'correo.xlsx');
  }
}
