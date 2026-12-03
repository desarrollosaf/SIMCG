import {
  BadRequestException,
  Body,
  Controller,
  Post,
  Req,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { JwtAuthGuard, JwtPayload } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import type { ArchivoSubido } from '../common/archivo-subido';
import { ROL_ADMINISTRADOR } from '../roles/roles.constants';
import { CargaRegistrosService } from './carga-registros.service';
import { MAX_BYTES_CSV } from './csv';
import { parsearMapeos, parsearSeleccion } from './opciones-carga';

// Quienes pueden dar de alta servidores (misma regla que el alta individual).
const ALTA = [ROL_ADMINISTRADOR, 'Registro'];

const actorId = (req: Request) => (req['user'] as JwtPayload).sub;

const MAX_ARCHIVOS = 10;

const subidaVarios = () =>
  FilesInterceptor('archivos', MAX_ARCHIVOS, {
    limits: { fileSize: MAX_BYTES_CSV, files: MAX_ARCHIVOS },
  });

const exigirArchivos = (
  archivos: ArchivoSubido[] | undefined,
): ArchivoSubido[] => {
  if (!archivos || archivos.length === 0) {
    throw new BadRequestException('Falta el archivo');
  }
  return archivos;
};

@Controller('carga-registros')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CargaRegistrosController {
  constructor(private readonly servidores: CargaRegistrosService) {}

  @Post('servidores/previsualizar-varios')
  @Roles(...ALTA)
  @UseInterceptors(subidaVarios())
  previsualizarVarios(
    @UploadedFiles() archivos: ArchivoSubido[] | undefined,
    @Body('mapeos') mapeos?: string,
  ) {
    const lista = exigirArchivos(archivos);
    const porArchivo = parsearMapeos(mapeos, lista.length);
    return this.servidores.previsualizarVarios(
      lista.map((archivo, i) => ({ archivo, opciones: porArchivo[i] })),
    );
  }

  @Post('servidores/confirmar-varios')
  @Roles(...ALTA)
  @UseInterceptors(subidaVarios())
  confirmarVarios(
    @UploadedFiles() archivos: ArchivoSubido[] | undefined,
    @Req() req: Request,
    @Body('mapeos') mapeos?: string,
    @Body('seleccion') seleccion?: string,
  ) {
    const lista = exigirArchivos(archivos);
    const porArchivo = parsearMapeos(mapeos, lista.length);
    return this.servidores.confirmarVarios(
      lista.map((archivo, i) => ({ archivo, opciones: porArchivo[i] })),
      parsearSeleccion(seleccion, lista.length),
      actorId(req),
    );
  }
}
