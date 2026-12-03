import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { JwtAuthModule } from '../auth/jwt-auth.module';
import { MODELOS_DECLARANET, MODELOS_SERVIDORES } from '../database/models';
import { Folio } from '../database/models/folio.model';
import { ReportesModule } from '../reportes/reportes.module';
import { EstadisticasController } from './estadisticas.controller';
import { EstadisticasService } from './estadisticas.service';

@Module({
  imports: [
    SequelizeModule.forFeature([...MODELOS_SERVIDORES, Folio]),
    SequelizeModule.forFeature(MODELOS_DECLARANET, 'declaranet'),
    JwtAuthModule,
    ReportesModule,
  ],
  controllers: [EstadisticasController],
  providers: [EstadisticasService],
})
export class EstadisticasModule {}
