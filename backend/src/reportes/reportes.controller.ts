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
import { ROLES_SIMCG } from '../roles/roles.constants';
import {
  EstadisticasDto,
  OficioOmisoDto,
  OficioPreventivoDto,
  RangoFechasDto,
  ReporteDependenciasDto,
  ReporteGeneralDto,
  ReporteNoObligadosDto,
  SituacionServidorPdfDto,
  TODAS_LAS_DEPENDENCIAS,
  TODOS_LOS_MOVIMIENTOS,
  ReporteCorreoDto,
} from './dto/reportes.dto';
import { EstadisticasService } from './estadisticas.service';
import { FiscalService } from './fiscal.service';
import { OficiosService } from './oficios.service';
import { ReportesService } from './reportes.service';
import { SituacionServidorService } from './situacion-servidor.service';

const usuarioId = (req: Request) => (req['user'] as JwtPayload).sub;

// Como en el sistema viejo: Consulta, Administrador, Estadistica y Estadistica2.
export const ROLES_REPORTES = ROLES_SIMCG.filter((rol) => rol !== 'Registro');

@Controller('reportes')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...ROLES_REPORTES)
export class ReportesController {
  constructor(
    private readonly reportes: ReportesService,
    private readonly oficios: OficiosService,
    private readonly situacionServidor: SituacionServidorService,
    private readonly estadisticas: EstadisticasService,
    private readonly fiscal: FiscalService,
  ) {}

  @Get('estadisticas')
  estadisticasPorRango(@Query() query: EstadisticasDto) {
    return this.estadisticas.generar(query.fecha_inicio, query.fecha_fin);
  }

  @Get('omisos')
  omisos(@Query() query: RangoFechasDto) {
    return this.reportes.omisos(query.fecha_inicio, query.fecha_fin);
  }

  @Get('preventivos')
  preventivos() {
    return this.reportes.preventivos();
  }

  @Get('aclaraciones')
  aclaraciones() {
    return this.reportes.aclaraciones();
  }

  @Get('fiscal')
  fiscalFilas() {
    return this.fiscal.fiscal();
  }

  @Get('fiscal/excel')
  async fiscalExcel() {
    return respuestaExcel(await this.fiscal.excelFiscal(), 'fiscal.xlsx');
  }

  @Get('fiscal/aclaraciones')
  fiscalAclaraciones() {
    return this.fiscal.aclaraciones();
  }

  @Get('fiscal/aclaraciones/excel')
  async fiscalAclaracionesExcel() {
    return respuestaExcel(
      await this.fiscal.excelAclaraciones(),
      'fiscal-aclaraciones.xlsx',
    );
  }

  @Get('fiscal/documento/:documentoSatId')
  async fiscalDocumento(
    @Param('documentoSatId', ParseIntPipe) documentoSatId: number,
  ) {
    const pdf = await this.fiscal.pdfFiscal(documentoSatId);
    return respuestaPdf(pdf, `comprobante-fiscal-${documentoSatId}.pdf`);
  }

  @Get('fiscal/aclaraciones/documento/:aclaracionId')
  async fiscalAclaracionDocumento(
    @Param('aclaracionId', ParseIntPipe) aclaracionId: number,
  ) {
    const pdf = await this.fiscal.pdfAclaracion(aclaracionId);
    return respuestaPdf(pdf, `aclaracion-fiscal-${aclaracionId}.pdf`);
  }

  @Get('padron')
  padron() {
    return this.reportes.padron();
  }

  @Get('dependencias')
  dependencias(@Query() query: ReporteDependenciasDto) {
    return this.reportes.dependencias({
      dependenciaId:
        query.dependencia === TODAS_LAS_DEPENDENCIAS
          ? null
          : Number(query.dependencia),
      fechaInicio: query.fecha_inicio,
      fechaFin: query.fecha_fin,
      tipoMovimientoId:
        query.movimiento === TODOS_LOS_MOVIMIENTOS
          ? null
          : Number(query.movimiento),
    });
  }

  @Get('situacion-servidor/servidores')
  servidoresSituacion() {
    return this.situacionServidor.servidores();
  }

  @Post('situacion-servidor/:servidorId/pdf')
  async situacionServidorPdf(
    @Param('servidorId', ParseIntPipe) servidorId: number,
    @Body() dto: SituacionServidorPdfDto,
  ) {
    const pdf = await this.situacionServidor.generarPdf(
      servidorId,
      dto.observaciones,
    );
    return respuestaPdf(pdf.buffer, pdf.nombre);
  }

  @Get('omisos/:declaracionId/oficio-previo')
  oficioPrevioOmiso(@Param('declaracionId', ParseIntPipe) id: number) {
    return this.oficios.oficioPrevio(id, TIPO_CORREO_REMISION);
  }

  @Get('preventivos/:declaracionId/oficio-previo')
  oficioPrevioPreventivo(@Param('declaracionId', ParseIntPipe) id: number) {
    return this.oficios.oficioPrevio(id, TIPO_CORREO_PREVENTIVO);
  }

  @Post('omisos/oficio')
  async oficioOmiso(@Body() dto: OficioOmisoDto, @Req() req: Request) {
    const pdf = await this.oficios.generarRemision(dto, usuarioId(req));
    return respuestaPdf(pdf.buffer, pdf.nombre);
  }

  @Post('preventivos/oficio')
  async oficioPreventivo(
    @Body() dto: OficioPreventivoDto,
    @Req() req: Request,
  ) {
    const pdf = await this.oficios.generarPreventivo(dto, usuarioId(req));
    return respuestaPdf(pdf.buffer, pdf.nombre);
  }

  /** Si los correos salen de verdad o se quedan en desarrollo (para avisar antes de enviar). */
  @Get('envios/modo')
  modoEnvios() {
    return this.oficios.modoEnvios();
  }

  @Post('preventivos/:declaracionId/correo')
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
  async correosExcel(@Query() query: ReporteCorreoDto) {
    const buffer = await this.reportes.excelCorreos(
      query.tipo,
      query.fecha_inicio,
      query.fecha_fin,
    );
    return respuestaExcel(buffer, 'correo.xlsx');
  }

  @Get('general/excel')
  async generalExcel(@Query() query: ReporteGeneralDto) {
    const buffer = await this.reportes.general({
      dependenciaId:
        query.dependencia === TODAS_LAS_DEPENDENCIAS
          ? null
          : Number(query.dependencia),
      fechaInicio: query.fecha_inicio,
      fechaFin: query.fecha_fin,
      tipoMovimientoId: query.tipo_movimiento_id,
      enviados: query.enviados === 1,
    });
    return respuestaExcel(buffer, 'general.xlsx');
  }

  @Get('no-obligados/excel')
  async noObligadosExcel(@Query() query: ReporteNoObligadosDto) {
    const buffer = await this.reportes.noObligados({
      dependenciaId:
        query.dependencia === TODAS_LAS_DEPENDENCIAS
          ? null
          : Number(query.dependencia),
      fechaInicio: query.fecha_inicio,
      fechaFin: query.fecha_fin,
      tipoMovimientoId: query.tipo_movimiento_id,
    });
    return respuestaExcel(buffer, 'no-obligados.xlsx');
  }
}
