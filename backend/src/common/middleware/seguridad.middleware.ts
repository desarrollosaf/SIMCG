import type { NextFunction, Request, Response } from 'express';

/**
 * Cabeceras de seguridad para las respuestas del API. Cache-Control: no-store se pone
 * solo a respuestas JSON que no hayan fijado su propio Cache-Control (las descargas
 * conservan el suyo).
 */
export function seguridadMiddleware(
  _req: Request,
  res: Response,
  next: NextFunction,
): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');

  const writeHead = res.writeHead.bind(res) as (...args: unknown[]) => Response;
  res.writeHead = ((...args: unknown[]) => {
    if (!res.getHeader('Cache-Control')) {
      const tipo = String(res.getHeader('Content-Type') ?? '');
      if (tipo.includes('application/json')) {
        res.setHeader('Cache-Control', 'no-store');
      }
    }
    return writeHead(...args);
  }) as Response['writeHead'];
  next();
}
