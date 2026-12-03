import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

/** Datos de la petición que se guardan junto a cada cambio auditado. */
export interface ContextoAuditoria {
  usuarioId: number | null;
  ip: string | null;
  url: string | null;
  userAgent: string | null;
}

const almacen = new AsyncLocalStorage<ContextoAuditoria>();
const MAX_USER_AGENT = 1023;

/** Contexto de la petición en curso (undefined fuera de una petición: scripts, tareas). */
export const contextoActual = (): ContextoAuditoria | undefined =>
  almacen.getStore();

/** Corre `fn` con un contexto propio; todo lo asíncrono que lance lo hereda. */
export const conContextoAuditoria = <T>(
  contexto: ContextoAuditoria,
  fn: () => T,
): T => almacen.run(contexto, fn);

/** Lo llama el guard de JWT en cuanto sabe quién es el usuario de la petición. */
export const fijarUsuarioAuditoria = (usuarioId: number): void => {
  const contexto = almacen.getStore();
  if (contexto) contexto.usuarioId = usuarioId;
};

/** Quita el prefijo IPv4-mapeado ("::ffff:1.2.3.4") que Node deja en las IPv4. */
export const normalizarIp = (ip: string | undefined | null): string | null => {
  const limpia = ip?.trim().replace(/^::ffff:/i, '');
  return limpia ? limpia.slice(0, 45) : null;
};

/**
 * Abre el contexto de auditoría por petición. `req.ip` ya respeta X-Forwarded-For
 * según el ajuste `trust proxy` de la app (ver main.ts).
 */
@Injectable()
export class ContextoAuditoriaMiddleware implements NestMiddleware {
  use(req: Request, _res: Response, next: NextFunction): void {
    const host = req.get('host');
    const contexto: ContextoAuditoria = {
      usuarioId: null,
      ip: normalizarIp(req.ip),
      url: host ? `${req.protocol}://${host}${req.originalUrl}` : null,
      userAgent: req.get('user-agent')?.slice(0, MAX_USER_AGENT) ?? null,
    };
    conContextoAuditoria(contexto, next);
  }
}
