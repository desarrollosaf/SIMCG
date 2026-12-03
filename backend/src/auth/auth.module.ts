import { Module } from '@nestjs/common';
import { JwtAuthModule } from './jwt-auth.module';
import { AuthController } from './auth.controller';
import { LimiteIntentosService } from './limite-intentos.service';

@Module({
  imports: [JwtAuthModule],
  controllers: [AuthController],
  providers: [LimiteIntentosService],
  exports: [JwtAuthModule],
})
export class AuthModule {}
