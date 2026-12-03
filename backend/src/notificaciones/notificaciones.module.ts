import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { RegistroAuditoriaModule } from '../auditoria/registro-auditoria.module';
import { JwtAuthModule } from '../auth/jwt-auth.module';
import { MODELOS_DECLARANET, MODELOS_SERVIDORES } from '../database/models';
import { NotificacionesController } from './notificaciones.controller';
import { NotificacionesService } from './notificaciones.service';

@Module({
  imports: [
    SequelizeModule.forFeature(MODELOS_SERVIDORES),
    SequelizeModule.forFeature(MODELOS_DECLARANET, 'declaranet'),
    JwtAuthModule,
    RegistroAuditoriaModule,
  ],
  controllers: [NotificacionesController],
  providers: [NotificacionesService],
})
export class NotificacionesModule {}
