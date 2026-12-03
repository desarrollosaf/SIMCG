import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { respuestaExcel, respuestaPdf } from '../documentos/respuestas';
import {
  ReporteDependenciasDto,
  ReporteGeneralDto,
  ReporteNoObligadosDto,
  SituacionServidorPdfDto,
  TODAS_LAS_DEPENDENCIAS,
  TODOS_LOS_MOVIMIENTOS,
} from '../reportes/dto/reportes.dto';
import { respuestaGeneralExcel } from '../reportes/reporte-general';
import { ReportesService } from '../reportes/reportes.service';
import { ROLES_REPORTES } from '../common/roles-pantallas';
import { SituacionServidorService } from './situacion-servidor.service';

/** Grupo «Reportes» del menú. */
@Controller('reportes')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...ROLES_REPORTES)
export class ReportesController {
  constructor(
    private readonly reportes: ReportesService,
    private readonly situacionServidor: SituacionServidorService,
  ) {}

  @Get('general/excel')
  @Roles(...ROLES_REPORTES)
  generalExcel(@Query() query: ReporteGeneralDto) {
    return respuestaGeneralExcel(this.reportes, query);
  }

  @Get('no-obligados/excel')
  @Roles(...ROLES_REPORTES)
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

  @Get('situacion-padron')
  @Roles(...ROLES_REPORTES)
  padron() {
    return this.reportes.padron();
  }

  @Get('situacion-dependencia')
  @Roles(...ROLES_REPORTES)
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
  @Roles(...ROLES_REPORTES)
  servidoresSituacion() {
    return this.situacionServidor.servidores();
  }

  @Post('situacion-servidor/:servidorId/pdf')
  @Roles(...ROLES_REPORTES)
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
}
