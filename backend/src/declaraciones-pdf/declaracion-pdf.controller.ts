import { Controller, Get, Param, ParseIntPipe } from '@nestjs/common';
import { Roles } from '../auth/decorators/roles.decorator';
import { Autenticado } from '../common/autenticado';
import { respuestaPdf } from '../documentos/respuestas';
import { ROLES_REPORTES } from '../common/roles-pantallas';
import { DeclaracionPdfService, NOMBRE_PDF } from './declaracion-pdf.service';

// Igual que el sistema anterior y el frontend: solo Administrador y Consulta.

@Controller('servidores/:servidorId/declaraciones/:declaracionId')
@Autenticado()
@Roles(...ROLES_REPORTES)
export class DeclaracionPdfController {
  constructor(private readonly servicio: DeclaracionPdfService) {}

  /** declaracion/{id}/{declaracion_id}: declaración pública. */
  @Get('pdf')
  async publica(
    @Param('servidorId', ParseIntPipe) servidorId: number,
    @Param('declaracionId', ParseIntPipe) declaracionId: number,
  ) {
    const pdf = await this.servicio.generar(servidorId, declaracionId, false);
    return respuestaPdf(pdf, NOMBRE_PDF);
  }

  /** declaracionp/{id}/{declaracion_id}: declaración privada. */
  @Get('pdf-privada')
  async privada(
    @Param('servidorId', ParseIntPipe) servidorId: number,
    @Param('declaracionId', ParseIntPipe) declaracionId: number,
  ) {
    const pdf = await this.servicio.generar(servidorId, declaracionId, true);
    return respuestaPdf(pdf, NOMBRE_PDF);
  }
}
