import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { JwtAuthModule } from '../auth/jwt-auth.module';
import { Folio } from '../database/models/folio.model';
import { MODELOS_DECLARANET, MODELOS_SERVIDORES } from '../database/models';
import { EstadisticasService } from './estadisticas.service';
import { DeclaranetService } from './declaranet.service';
import { FiscalService } from './fiscal.service';
import { OficiosService } from './oficios.service';
import { ReportesController } from './reportes.controller';
import { ReportesService } from './reportes.service';
import { SituacionServidorService } from './situacion-servidor.service';

@Module({
  imports: [
    SequelizeModule.forFeature([...MODELOS_SERVIDORES, Folio]),
    SequelizeModule.forFeature(MODELOS_DECLARANET, 'declaranet'),
    JwtAuthModule,
  ],
  controllers: [ReportesController],
  providers: [
    ReportesService,
    OficiosService,
    SituacionServidorService,
    EstadisticasService,
    DeclaranetService,
    FiscalService,
  ],
  exports: [ReportesService],
})
export class ReportesModule {}
