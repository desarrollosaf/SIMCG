import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { MODELOS_DECLARANET, MODELOS_SERVIDORES } from '../database/models';
import { RegistroAuditoriaModule } from '../auditoria/registro-auditoria.module';
import { JwtAuthModule } from '../auth/jwt-auth.module';
import { LibrosCierreController } from './libros-cierre.controller';
import { LibrosCierreService } from './libros-cierre.service';

@Module({
  imports: [
    SequelizeModule.forFeature(MODELOS_SERVIDORES),
    SequelizeModule.forFeature(MODELOS_DECLARANET, 'declaranet'),
    JwtAuthModule,
    RegistroAuditoriaModule,
  ],
  controllers: [LibrosCierreController],
  providers: [LibrosCierreService],
})
export class LibrosCierreModule {}
