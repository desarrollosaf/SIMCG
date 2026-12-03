import { Module } from '@nestjs/common';
import { JwtAuthModule } from '../auth/jwt-auth.module';
import { ReportesModule } from '../reportes/reportes.module';
import { DeteccionController } from './deteccion.controller';

@Module({
  imports: [JwtAuthModule, ReportesModule],
  controllers: [DeteccionController],
})
export class DeteccionModule {}
