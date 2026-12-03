import {
  MiddlewareConsumer,
  Module,
  NestModule,
  RequestMethod,
} from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { MODELOS_DECLARANET, MODELOS_SERVIDORES } from '../database/models';
import { Audit } from '../database/models/audit.model';
import { AuditoriaHooksService } from './auditoria-hooks.service';
import { ContextoAuditoriaMiddleware } from './contexto-auditoria';
import { RegistroAuditoriaModule } from './registro-auditoria.module';

@Module({
  imports: [
    SequelizeModule.forFeature([Audit, ...MODELOS_SERVIDORES]),
    SequelizeModule.forFeature(MODELOS_DECLARANET, 'declaranet'),
    RegistroAuditoriaModule,
  ],
  providers: [AuditoriaHooksService],
})
export class AuditoriaModule implements NestModule {
  // Todas las peticiones llevan su usuario, IP y URL a la bitácora de cambios.
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(ContextoAuditoriaMiddleware)
      .forRoutes({ path: '*path', method: RequestMethod.ALL });
  }
}
