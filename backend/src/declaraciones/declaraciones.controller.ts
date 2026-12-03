import {
  Controller,
  Get,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { respuestaExcel, respuestaPdf } from '../documentos/respuestas';
import { FiscalService } from './fiscal.service';
import { ReportesService } from '../reportes/reportes.service';
import { ROLES_DECLARACIONES } from '../common/roles-pantallas';

/** Grupo «Declaraciones» del menú: fiscal, aclaraciones fiscal y aclaraciones. */
@Controller('declaraciones')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...ROLES_DECLARACIONES)
export class DeclaracionesController {
  constructor(
    private readonly reportes: ReportesService,
    private readonly fiscal: FiscalService,
  ) {}

  @Get('aclaraciones')
  @Roles(...ROLES_DECLARACIONES)
  aclaraciones() {
    return this.reportes.aclaraciones();
  }

  @Get('fiscal')
  @Roles(...ROLES_DECLARACIONES)
  fiscalFilas() {
    return this.fiscal.fiscal();
  }

  @Get('fiscal/excel')
  @Roles(...ROLES_DECLARACIONES)
  async fiscalExcel() {
    return respuestaExcel(await this.fiscal.excelFiscal(), 'fiscal.xlsx');
  }

  @Get('fiscal/documento/:documentoSatId')
  @Roles(...ROLES_DECLARACIONES)
  async fiscalDocumento(
    @Param('documentoSatId', ParseIntPipe) documentoSatId: number,
  ) {
    const pdf = await this.fiscal.pdfFiscal(documentoSatId);
    return respuestaPdf(pdf, `comprobante-fiscal-${documentoSatId}.pdf`);
  }

  @Get('aclaraciones-fiscal')
  @Roles(...ROLES_DECLARACIONES)
  fiscalAclaraciones() {
    return this.fiscal.aclaraciones();
  }

  @Get('aclaraciones-fiscal/excel')
  @Roles(...ROLES_DECLARACIONES)
  async fiscalAclaracionesExcel() {
    return respuestaExcel(
      await this.fiscal.excelAclaraciones(),
      'aclaraciones-fiscal.xlsx',
    );
  }

  @Get('aclaraciones-fiscal/documento/:aclaracionId')
  @Roles(...ROLES_DECLARACIONES)
  async fiscalAclaracionDocumento(
    @Param('aclaracionId', ParseIntPipe) aclaracionId: number,
  ) {
    const pdf = await this.fiscal.pdfAclaracion(aclaracionId);
    return respuestaPdf(pdf, `aclaracion-fiscal-${aclaracionId}.pdf`);
  }
}
