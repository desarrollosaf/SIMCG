import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard, JwtPayload } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { ArchivoSubido } from '../common/archivo-subido';
import { ROL_ADMINISTRADOR } from '../roles/roles.constants';
import {
  DestinatariosDto,
  EnviarNotificacionDto,
} from './dto/notificaciones.dto';
import {
  MAX_IMAGEN_BYTES,
  NotificacionesService,
} from './notificaciones.service';

const actorId = (req: Request) => (req['user'] as JwtPayload).sub;

@Controller('notificaciones')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(ROL_ADMINISTRADOR)
export class NotificacionesController {
  constructor(private readonly notificaciones: NotificacionesService) {}

  /** Cuántos correos saldrían con estos filtros. */
  @Get('destinatarios')
  destinatarios(@Query() query: DestinatariosDto) {
    return this.notificaciones.resumen(query);
  }

  @Post()
  @HttpCode(202)
  @UseInterceptors(
    FileInterceptor('imagen', {
      limits: { fileSize: MAX_IMAGEN_BYTES, files: 1 },
    }),
  )
  enviar(
    @Body() dto: EnviarNotificacionDto,
    @UploadedFile() imagen: ArchivoSubido | undefined,
    @Req() req: Request,
  ) {
    return this.notificaciones.enviar(dto, imagen, actorId(req));
  }

  @Get('envios/:id')
  estado(@Param('id') id: string) {
    return this.notificaciones.estado(id);
  }
}
