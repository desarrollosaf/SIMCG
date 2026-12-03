import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { JwtAuthModule } from '../auth/jwt-auth.module';
import { MODELOS_DECLARANET, MODELOS_SERVIDORES } from '../database/models';
import { ReportesModule } from '../reportes/reportes.module';
import { DeclaranetService } from './declaranet.service';
import { DeclaracionesController } from './declaraciones.controller';
import { FiscalService } from './fiscal.service';

@Module({
  imports: [
    SequelizeModule.forFeature(MODELOS_SERVIDORES),
    SequelizeModule.forFeature(MODELOS_DECLARANET, 'declaranet'),
    JwtAuthModule,
    ReportesModule,
  ],
  controllers: [DeclaracionesController],
  providers: [FiscalService, DeclaranetService],
})
export class DeclaracionesModule {}
