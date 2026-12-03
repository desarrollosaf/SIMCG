import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import {
  EstadisticasDto,
  ReporteGeneralDto,
} from '../reportes/dto/reportes.dto';
import { EstadisticasService } from './estadisticas.service';
import { respuestaGeneralExcel } from '../reportes/reporte-general';
import { ReportesService } from '../reportes/reportes.service';
import { ROLES_ESTADISTICAS } from '../common/roles-pantallas';

/** Grupo «Estadísticas» del menú. */
@Controller('estadisticas')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...ROLES_ESTADISTICAS)
export class EstadisticasController {
  constructor(
    private readonly reportes: ReportesService,
    private readonly estadisticas: EstadisticasService,
  ) {}

  @Get()
  @Roles(...ROLES_ESTADISTICAS)
  estadisticasPorRango(@Query() query: EstadisticasDto) {
    return this.estadisticas.generar(query.fecha_inicio, query.fecha_fin);
  }

  /** La pantalla Estadísticas exporta el mismo Excel general de Reportes. */
  @Get('excel')
  @Roles(...ROLES_ESTADISTICAS)
  generalExcel(@Query() query: ReporteGeneralDto) {
    return respuestaGeneralExcel(this.reportes, query);
  }
}
