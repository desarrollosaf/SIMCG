import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';

type Estado = 'ok' | 'error';

@Controller('health')
export class HealthController {
  constructor(
    @InjectConnection() private readonly principal: Sequelize,
    @InjectConnection('declaranet') private readonly declaranet: Sequelize,
  ) {}

  // Público: solo dice si todo está bien, sin detallar qué base falla.
  @Get()
  async check() {
    const [principal, declaranet] = await Promise.all([
      this.probar(this.principal),
      this.probar(this.declaranet),
    ]);
    if (principal === 'ok' && declaranet === 'ok') return { status: 'ok' };
    throw new ServiceUnavailableException({ status: 'error' });
  }

  private async probar(conexion: Sequelize): Promise<Estado> {
    try {
      await conexion.authenticate();
      return 'ok';
    } catch {
      return 'error';
    }
  }
}
