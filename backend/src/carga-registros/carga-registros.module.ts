import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { MODELOS_DECLARANET, MODELOS_SERVIDORES } from '../database/models';
import { JwtAuthModule } from '../auth/jwt-auth.module';
import { ServidoresModule } from '../servidores/servidores.module';
import { CargaRegistrosController } from './carga-registros.controller';
import { CargaRegistrosService } from './carga-registros.service';

@Module({
  imports: [
    SequelizeModule.forFeature(MODELOS_SERVIDORES),
    SequelizeModule.forFeature(MODELOS_DECLARANET, 'declaranet'),
    JwtAuthModule,
    ServidoresModule,
  ],
  controllers: [CargaRegistrosController],
  providers: [CargaRegistrosService],
})
export class CargaRegistrosModule {}
