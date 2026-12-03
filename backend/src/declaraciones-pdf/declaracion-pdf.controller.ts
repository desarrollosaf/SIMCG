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
import { respuestaPdf } from '../documentos/respuestas';
import { ROL_ADMINISTRADOR } from '../roles/roles.constants';
import { DeclaracionPdfService, NOMBRE_PDF } from './declaracion-pdf.service';

// Igual que el sistema anterior y el frontend: solo Administrador y Consulta.
const ROLES_PDF = [ROL_ADMINISTRADOR, 'Consulta'];

@Controller('servidores/:servidorId/declaraciones/:declaracionId')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...ROLES_PDF)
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
