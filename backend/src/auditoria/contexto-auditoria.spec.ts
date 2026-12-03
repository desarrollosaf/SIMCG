import type { Request, Response } from 'express';
import {
  ContextoAuditoriaMiddleware,
  conContextoAuditoria,
  contextoActual,
  fijarUsuarioAuditoria,
  normalizarIp,
} from './contexto-auditoria';

describe('normalizarIp', () => {
  it('quita el prefijo IPv4-mapeado', () => {
    expect(normalizarIp('::ffff:187.1.2.3')).toBe('187.1.2.3');
  });
  it('deja intactas IPv4 e IPv6 normales', () => {
    expect(normalizarIp('10.0.0.1')).toBe('10.0.0.1');
    expect(normalizarIp('2001:db8::1')).toBe('2001:db8::1');
  });
  it('vacío o ausente es null', () => {
    expect(normalizarIp(undefined)).toBeNull();
    expect(normalizarIp('  ')).toBeNull();
  });
});

describe('contexto de auditoría', () => {
  it('fuera de una petición no hay contexto y fijar usuario no hace nada', () => {
    expect(contextoActual()).toBeUndefined();
    expect(() => fijarUsuarioAuditoria(3)).not.toThrow();
  });

  it('el usuario fijado es visible en lo asíncrono de la misma petición', async () => {
    const contexto = { usuarioId: null, ip: null, url: null, userAgent: null };
    const visto = await conContextoAuditoria(contexto, async () => {
      fijarUsuarioAuditoria(9);
      await new Promise((r) => setTimeout(r, 1));
      return contextoActual()?.usuarioId;
    });
    expect(visto).toBe(9);
  });

  it('dos peticiones simultáneas no se mezclan', async () => {
    const pedir = (id: number) =>
      conContextoAuditoria(
        { usuarioId: null, ip: null, url: null, userAgent: null },
        async () => {
          fijarUsuarioAuditoria(id);
          await new Promise((r) => setTimeout(r, 5 - id));
          return contextoActual()?.usuarioId;
        },
      );
    await expect(Promise.all([pedir(1), pedir(2)])).resolves.toEqual([1, 2]);
  });
});

describe('ContextoAuditoriaMiddleware', () => {
  it('guarda IP, URL completa y user-agent de la petición', () => {
    const req = {
      ip: '::ffff:187.1.2.3',
      protocol: 'https',
      originalUrl: '/api/servidores/7?x=1',
      get: (cabecera: string) =>
        ({ host: 'sitio.gob.mx', 'user-agent': 'Mozilla/5.0' })[cabecera],
    } as unknown as Request;
    let capturado;
    new ContextoAuditoriaMiddleware().use(req, {} as Response, () => {
      capturado = contextoActual();
    });
    expect(capturado).toEqual({
      usuarioId: null,
      ip: '187.1.2.3',
      url: 'https://sitio.gob.mx/api/servidores/7?x=1',
      userAgent: 'Mozilla/5.0',
    });
  });
});
