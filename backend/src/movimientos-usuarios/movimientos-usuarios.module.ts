import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { JwtAuthModule } from '../auth/jwt-auth.module';
import { MODELOS_DECLARANET, MODELOS_SERVIDORES } from '../database/models';
import { Audit } from '../database/models/audit.model';
import { MovimientosUsuariosController } from './movimientos-usuarios.controller';
import { MovimientosUsuariosService } from './movimientos-usuarios.service';

@Module({
  imports: [
    SequelizeModule.forFeature([Audit, ...MODELOS_SERVIDORES]),
    SequelizeModule.forFeature(MODELOS_DECLARANET, 'declaranet'),
    JwtAuthModule,
  ],
  controllers: [MovimientosUsuariosController],
  providers: [MovimientosUsuariosService],
})
export class MovimientosUsuariosModule {}
