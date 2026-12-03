import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { seguridadMiddleware } from './common/middleware/seguridad.middleware';
import { RechazarHtmlPipe } from './common/pipes/rechazar-html.pipe';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // No anunciar el framework en las respuestas.
  app.disable('x-powered-by');
  // IP real del cliente (bitácora de movimientos y límite de intentos de login): se confía
  // en X-Forwarded-For solo de los proxies indicados (nginx = 1 salto). 0 = sin proxy.
  const saltosProxy = parseInt(process.env.TRUST_PROXY_SALTOS ?? '1', 10);
  app.set('trust proxy', Number.isNaN(saltosProxy) ? 1 : saltosProxy);
  app.setGlobalPrefix('api');
  app.use(seguridadMiddleware);

  // El front llega por el mismo origen (proxy), así que CORS queda apagado salvo que
  // CORS_ORIGENES (lista separada por comas) indique los orígenes permitidos.
  const origenes = (process.env.CORS_ORIGENES ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter((o) => o !== '');
  if (origenes.length > 0) app.enableCors({ origin: origenes });

  // Primero se rechaza HTML/scripts y luego se valida la forma de los datos.
  app.useGlobalPipes(
    new RechazarHtmlPipe(),
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidUnknownValues: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
