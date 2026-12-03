import { HttpException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LimiteIntentosService } from './limite-intentos.service';

const crear = (env: Record<string, string> = {}) =>
  new LimiteIntentosService({ get: (k: string) => env[k] } as ConfigService);

describe('LimiteIntentosService', () => {
  it('permite hasta 5 fallos y al sexto responde 429', () => {
    const s = crear();
    for (let i = 0; i < 5; i++) {
      expect(() => s.verificar('1.1.1.1', 'a@x.com')).not.toThrow();
      s.registrarFallo('1.1.1.1', 'a@x.com');
    }
    try {
      s.verificar('1.1.1.1', 'a@x.com');
      fail('debió lanzar');
    } catch (e) {
      expect((e as HttpException).getStatus()).toBe(429);
      expect((e as HttpException).message).toBe(
        'Demasiados intentos. Espera unos minutos e intenta de nuevo.',
      );
    }
  });

  it('cuenta por correo aunque cambie la IP, y por IP aunque cambie el correo', () => {
    const s = crear({ LOGIN_MAX_INTENTOS: '2', LOGIN_MAX_INTENTOS_IP: '2' });
    s.registrarFallo('1.1.1.1', 'a@x.com');
    s.registrarFallo('2.2.2.2', 'A@x.com ');
    expect(() => s.verificar('3.3.3.3', 'a@x.com')).toThrow(HttpException);

    s.registrarFallo('9.9.9.9', 'b@x.com');
    s.registrarFallo('9.9.9.9', 'c@x.com');
    expect(() => s.verificar('9.9.9.9', 'd@x.com')).toThrow(HttpException);
  });

  it('la IP tiene un tope más alto que el correo (oficina detrás del mismo proxy)', () => {
    const s = crear({ LOGIN_MAX_INTENTOS: '2', LOGIN_MAX_INTENTOS_IP: '4' });
    s.registrarFallo('9.9.9.9', 'b@x.com');
    s.registrarFallo('9.9.9.9', 'c@x.com');
    s.registrarFallo('9.9.9.9', 'd@x.com');
    expect(() => s.verificar('9.9.9.9', 'e@x.com')).not.toThrow();
    s.registrarFallo('9.9.9.9', 'e@x.com');
    expect(() => s.verificar('9.9.9.9', 'f@x.com')).toThrow(HttpException);
  });

  it('los fallos salen de la ventana con el tiempo', () => {
    const s = crear({ LOGIN_MAX_INTENTOS: '1', LOGIN_VENTANA_MINUTOS: '15' });
    const t0 = 1_000_000;
    s.registrarFallo('1.1.1.1', 'a@x.com', t0);
    expect(() => s.verificar('1.1.1.1', 'a@x.com', t0 + 60_000)).toThrow();
    expect(() =>
      s.verificar('1.1.1.1', 'a@x.com', t0 + 15 * 60_000 + 1),
    ).not.toThrow();
  });

  it('un inicio de sesión correcto limpia el contador del correo', () => {
    const s = crear({ LOGIN_MAX_INTENTOS: '2' });
    s.registrarFallo('1.1.1.1', 'a@x.com');
    s.reiniciar('a@x.com');
    s.registrarFallo('2.2.2.2', 'a@x.com');
    expect(() => s.verificar('3.3.3.3', 'a@x.com')).not.toThrow();
  });

  it('limpiar borra las claves vencidas para no crecer sin límite', () => {
    const s = crear();
    s.registrarFallo('1.1.1.1', 'a@x.com', 0);
    expect(s.tamano).toBe(2);
    s.limpiar(16 * 60_000);
    expect(s.tamano).toBe(0);
  });

  it('usa los valores por defecto si el .env trae basura', () => {
    const s = crear({ LOGIN_MAX_INTENTOS: 'x', LOGIN_VENTANA_MINUTOS: '-3' });
    expect(s.maxIntentos).toBe(5);
    expect(s.maxIntentosIp).toBe(30);
    expect(s.ventanaMs).toBe(15 * 60_000);
  });
});
