import { DOCUMENT } from '@angular/common';
import { Injectable, signal, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface AuthUser {
  id: number;
  nombre: string;
  email: string;
  roles: string[];
}

interface LoginResponse {
  token: string;
  usuario: AuthUser;
}

const TOKEN_KEY = 'simcg_token';
const USER_KEY = 'simcg_user';
// setTimeout no acepta más de ~24.8 días; la sesión dura a lo mucho una semana.
const ESPERA_MAXIMA_MS = 2_147_483_647;

/** Momento (ms) en que vence el token según su campo exp; null si no se puede leer. */
export function venceToken(token: string): number | null {
  try {
    const parte = token.split('.')[1];
    const base64 = parte.replace(/-/g, '+').replace(/_/g, '/');
    const relleno = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const { exp } = JSON.parse(atob(relleno)) as { exp?: unknown };
    return typeof exp === 'number' ? exp * 1000 : null;
  } catch {
    return null;
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);
  private temporizador: ReturnType<typeof setTimeout> | undefined;

  readonly currentUser = signal<AuthUser | null>(this.readStoredUser());

  constructor() {
    // El token caduca en el cierre semanal (viernes en la noche). Al vencer, la página
    // se recarga en el login aunque no haga ninguna petición. Al volver a la pestaña o
    // despertar el equipo se revisa otra vez, porque los temporizadores se pausan.
    const revisar = () => {
      if (this.token && this.vencido()) this.cerrarSesionVencida();
    };
    this.document.addEventListener('visibilitychange', revisar);
    this.document.defaultView?.addEventListener('focus', revisar);
    this.programarVencimiento();
  }

  login(email: string, password: string): Observable<LoginResponse> {
    return this.http
      .post<LoginResponse>(`${environment.apiUrl}/auth/login`, { email, password })
      .pipe(
        tap(({ token, usuario }) => {
          localStorage.setItem(TOKEN_KEY, token);
          localStorage.setItem(USER_KEY, JSON.stringify(usuario));
          this.currentUser.set(usuario);
          this.programarVencimiento();
        }),
      );
  }

  logout(): void {
    clearTimeout(this.temporizador);
    this.temporizador = undefined;
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    this.currentUser.set(null);
  }

  /** Sesión vencida o rechazada: borra la sesión y recarga la página en el login. */
  cerrarSesionVencida(): void {
    this.logout();
    const ventana = this.document.defaultView;
    if (!ventana || ventana.location.pathname.startsWith('/login')) return;
    ventana.location.assign('/login?motivo=sesion');
  }

  get token(): string | null {
    return localStorage.getItem(TOKEN_KEY);
  }

  get isAuthenticated(): boolean {
    return !!this.token && !this.vencido();
  }

  private vencido(): boolean {
    const token = this.token;
    const vence = token ? venceToken(token) : null;
    return vence !== null && vence <= Date.now();
  }

  private programarVencimiento(): void {
    clearTimeout(this.temporizador);
    const token = this.token;
    const vence = token ? venceToken(token) : null;
    if (vence === null) return;
    const espera = Math.min(Math.max(vence - Date.now(), 0), ESPERA_MAXIMA_MS);
    this.temporizador = setTimeout(() => {
      if (this.vencido()) this.cerrarSesionVencida();
      else this.programarVencimiento();
    }, espera);
  }

  private readStoredUser(): AuthUser | null {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  }
}
