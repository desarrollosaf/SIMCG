import { EventEmitter } from 'events';
import { seguridadMiddleware } from './seguridad.middleware';

const respuestaFalsa = (cabeceras: Record<string, string> = {}) => {
  const h: Record<string, string> = { ...cabeceras };
  const res = Object.assign(new EventEmitter(), {
    setHeader: (k: string, v: string) => (h[k.toLowerCase()] = v),
    getHeader: (k: string) => h[k.toLowerCase()],
    writeHead: jest.fn(),
  });
  return { res, h };
};

describe('seguridadMiddleware', () => {
  it('pone las cabeceras fijas y no-store a las respuestas JSON', () => {
    const { res, h } = respuestaFalsa({
      'content-type': 'application/json; charset=utf-8',
    });
    const next = jest.fn();
    seguridadMiddleware({} as never, res as never, next);
    res.writeHead(200);
    expect(next).toHaveBeenCalled();
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['x-frame-options']).toBe('DENY');
    expect(h['referrer-policy']).toBe('no-referrer');
    expect(h['cross-origin-resource-policy']).toBe('same-origin');
    expect(h['cache-control']).toBe('no-store');
  });

  it('no pisa el Cache-Control de una descarga', () => {
    const { res, h } = respuestaFalsa({
      'content-type': 'application/pdf',
      'cache-control': 'private, max-age=60',
    });
    seguridadMiddleware({} as never, res as never, jest.fn());
    res.writeHead(200);
    expect(h['cache-control']).toBe('private, max-age=60');
  });
});
