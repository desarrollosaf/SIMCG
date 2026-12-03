import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { randomBytes } from 'crypto';

// Traduce las frases más comunes que arma class-validator, para no mostrarle al usuario
// mensajes de error en inglés (ej. "diasHabilesPromesaPago must be an integer number").
const REEMPLAZOS: [RegExp, string][] = [
  [/should not be empty/g, 'no debe estar vacío'],
  [
    /must be longer than or equal to (\d+) characters/g,
    'debe tener al menos $1 caracteres',
  ],
  [
    /must be shorter than or equal to (\d+) characters/g,
    'debe tener máximo $1 caracteres',
  ],
  [/must be a string/g, 'debe ser texto'],
  [/must be an integer number/g, 'debe ser un número entero'],
  [
    /must be a number conforming to the specified constraints/g,
    'debe ser un número válido',
  ],
  [/must be a number/g, 'debe ser un número'],
  [/must be a valid ISO 8601 date string/g, 'debe ser una fecha válida'],
  [/must be a boolean value/g, 'debe ser verdadero o falso'],
  [/must be a valid enum value/g, 'tiene un valor no permitido'],
  [/must be an email/g, 'no es un correo válido'],
  [/must be an array/g, 'debe ser una lista'],
  [
    /an unknown value was passed to the validate function/g,
    'valor no permitido',
  ],
  [/Validation failed \(.*\)/g, 'El parámetro no es válido'],
];

const NO_ENCONTRADO = 'Recurso no encontrado';
const SOLICITUD_NO_VALIDA = 'La solicitud no es válida.';
// Mensajes en inglés que arman Express/multer; se sustituyen por uno genérico en español.
const MENSAJES_MULTER = [
  'Unexpected field',
  'Too many files',
  'Too many parts',
];

export function traducir(mensaje: string): string {
  return REEMPLAZOS.reduce(
    (acumulado, [patron, reemplazo]) => acumulado.replace(patron, reemplazo),
    mensaje,
  );
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      const status: number = exception.getStatus();
      const body = exception.getResponse();
      const mensaje = (body as { message?: unknown } | null)?.message;

      // Ruta o verbo inexistente: Nest arma "Cannot GET /api/xxx"; no se repite la ruta.
      if (
        status === Number(HttpStatus.NOT_FOUND) &&
        typeof mensaje === 'string' &&
        /^Cannot [A-Z]+ /.test(mensaje)
      ) {
        this.responder(response, status, NO_ENCONTRADO);
        return;
      }
      if (status === Number(HttpStatus.METHOD_NOT_ALLOWED)) {
        this.responder(response, status, 'Método no permitido');
        return;
      }
      // JSON mal formado o URL con codificación inválida: el mensaje original trae detalles del parser.
      if (
        exception.cause instanceof SyntaxError ||
        exception.cause instanceof URIError
      ) {
        this.responder(response, HttpStatus.BAD_REQUEST, SOLICITUD_NO_VALIDA);
        return;
      }
      if (status === Number(HttpStatus.PAYLOAD_TOO_LARGE)) {
        this.responder(
          response,
          status,
          'El contenido enviado es demasiado grande.',
        );
        return;
      }
      if (
        status === Number(HttpStatus.BAD_REQUEST) &&
        typeof mensaje === 'string' &&
        MENSAJES_MULTER.includes(mensaje)
      ) {
        this.responder(response, status, SOLICITUD_NO_VALIDA);
        return;
      }

      if (
        typeof body === 'object' &&
        body !== null &&
        Array.isArray((body as { message?: unknown }).message)
      ) {
        const original = body as { message: string[] };
        response
          .status(status)
          .json({ ...original, message: original.message.map(traducir) });
        return;
      }

      response.status(status).json(body);
      return;
    }

    // Error inesperado (ej. una columna que no soporta el texto capturado): se registra
    // completo en el servidor, pero al usuario solo se le muestra un mensaje genérico en español.
    // El código corto sale en ambos lados para poder ubicar en el log el error que vio el usuario.
    const codigo = randomBytes(3).toString('hex').toUpperCase();
    const request = host.switchToHttp().getRequest<Request>();
    this.logger.error(
      `Error no controlado [${codigo}] ${request?.method ?? ''} ${request?.originalUrl ?? ''}`,
      exception instanceof Error ? exception.stack : exception,
    );
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: `Ocurrió un error inesperado. Intenta de nuevo o contacta al administrador (código ${codigo}).`,
      codigo,
    });
  }

  private responder(response: Response, status: number, message: string) {
    response.status(status).json({ statusCode: status, message });
  }
}
