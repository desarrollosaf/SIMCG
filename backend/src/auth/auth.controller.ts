import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { LimiteIntentosService } from './limite-intentos.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly limite: LimiteIntentosService,
  ) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() loginDto: LoginDto, @Req() req: Request) {
    const ip = req.ip;
    // 429 si la IP o el correo ya agotaron sus intentos fallidos.
    this.limite.verificar(ip, loginDto.email);
    try {
      const respuesta = await this.authService.login(
        loginDto.email,
        loginDto.password,
      );
      this.limite.reiniciar(loginDto.email);
      return respuesta;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        this.limite.registrarFallo(ip, loginDto.email);
      }
      throw error;
    }
  }
}
