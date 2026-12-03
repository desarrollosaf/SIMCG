import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Audit } from '../database/models/audit.model';
import { RegistroAuditoriaService } from './registro-auditoria.service';

// Módulo aparte (sin dependencias de auth) para que cualquier módulo pueda registrar
// movimientos sin crear ciclos con AuditoriaModule.
@Module({
  imports: [SequelizeModule.forFeature([Audit])],
  providers: [RegistroAuditoriaService],
  exports: [RegistroAuditoriaService],
})
export class RegistroAuditoriaModule {}
