import { DOCUMENT } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthService, venceToken } from './auth.service';

// JWT de prueba con el exp indicado (segundos); la firma no se revisa en el cliente.
const jwt = (exp: number) => {
  const parte = (o: object) =>
    btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  return `${parte({ alg: 'HS256' })}.${parte({ sub: 1, exp })}.firma`;
};

describe('venceToken', () => {
  it('lee el exp del token en milisegundos', () => {
    expect(venceToken(jwt(1_800_000_000))).toBe(1_800_000_000_000);
  });

  it('devuelve null si el token no se puede leer', () => {
    expect(venceToken('basura')).toBeNull();
    expect(venceToken('a.b.c')).toBeNull();
  });
});

describe('AuthService: sesión vencida', () => {
  const escuchas: Record<string, () => void> = {};
  const ventana = {
    location: { pathname: '/padron/servidores', assign: vi.fn() },
    addEventListener: (tipo: string, fn: () => void) => (escuchas['ventana:' + tipo] = fn),
  };
  const documento = {
    defaultView: ventana,
    addEventListener: (tipo: string, fn: () => void) => (escuchas[tipo] = fn),
  };

  const crear = () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DOCUMENT, useValue: documento },
      ],
    });
    return TestBed.inject(AuthService);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-11T12:00:00Z'));
    localStorage.clear();
    ventana.location.pathname = '/padron/servidores';
    ventana.location.assign.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  const ahora = () => Math.floor(Date.now() / 1000);

  it('con el token vencido no está autenticado', () => {
    localStorage.setItem('simcg_token', jwt(ahora() - 10));
    expect(crear().isAuthenticated).toBe(false);
  });

  it('con el token vigente sí está autenticado', () => {
    localStorage.setItem('simcg_token', jwt(ahora() + 3600));
    expect(crear().isAuthenticated).toBe(true);
  });

  it('al llegar el vencimiento borra la sesión y recarga en el login', () => {
    localStorage.setItem('simcg_token', jwt(ahora() + 60));
    localStorage.setItem('simcg_user', JSON.stringify({ id: 1 }));
    const auth = crear();

    vi.advanceTimersByTime(59_000);
    expect(ventana.location.assign).not.toHaveBeenCalled();

    vi.advanceTimersByTime(2_000);
    expect(ventana.location.assign).toHaveBeenCalledWith('/login?motivo=sesion');
    expect(auth.token).toBeNull();
    expect(auth.currentUser()).toBeNull();
  });

  it('al volver a la pestaña revisa si la sesión ya venció', () => {
    localStorage.setItem('simcg_token', jwt(ahora() + 60));
    crear();
    // El equipo estuvo suspendido: el reloj avanzó pero el temporizador no corrió.
    vi.setSystemTime(Date.now() + 120_000);
    escuchas['visibilitychange']();
    expect(ventana.location.assign).toHaveBeenCalledWith('/login?motivo=sesion');
  });

  it('en el login no recarga la página', () => {
    ventana.location.pathname = '/login';
    localStorage.setItem('simcg_token', jwt(ahora() + 1));
    crear();
    vi.advanceTimersByTime(2_000);
    expect(ventana.location.assign).not.toHaveBeenCalled();
    expect(localStorage.getItem('simcg_token')).toBeNull();
  });

  it('cerrar sesión cancela el aviso de vencimiento', () => {
    localStorage.setItem('simcg_token', jwt(ahora() + 60));
    const auth = crear();
    auth.logout();
    vi.advanceTimersByTime(120_000);
    expect(ventana.location.assign).not.toHaveBeenCalled();
  });
});
