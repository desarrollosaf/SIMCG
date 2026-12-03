import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, shareReplay } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface Dependencia {
  id: number;
  nombre: string;
}

export interface Direccion extends Dependencia {
  dependenciaId: number;
}

export interface Departamento extends Dependencia {
  direccionId: number;
}

export interface TipoMovimiento {
  id: number;
  valor: string;
}

export interface Respuesta {
  id: number;
  respuesta: string;
}

export interface MotivoNoObligado {
  id: number;
  causa: string;
}

@Injectable({ providedIn: 'root' })
export class CatalogosService {
  private readonly http = inject(HttpClient);

  private readonly base = `${environment.apiUrl}/catalogos`;

  // Los catálogos no se editan desde el sistema: se piden una sola vez por sesión y por clave.
  // Si la petición falla, shareReplay no guarda el error y la siguiente llamada reintenta.
  private readonly cache = new Map<string, Observable<unknown>>();

  private cacheado<T>(clave: string, peticion: () => Observable<T>): Observable<T> {
    let obs = this.cache.get(clave) as Observable<T> | undefined;
    if (!obs) {
      obs = peticion().pipe(shareReplay(1));
      this.cache.set(clave, obs);
    }
    return obs;
  }

  dependencias(): Observable<Dependencia[]> {
    return this.cacheado('dependencias', () =>
      this.http.get<Dependencia[]>(`${this.base}/dependencias`),
    );
  }

  direcciones(dependenciaId: number): Observable<Direccion[]> {
    return this.cacheado(`direcciones:${dependenciaId}`, () => {
      const params = new HttpParams().set('dependencia', dependenciaId);
      return this.http.get<Direccion[]>(`${this.base}/direcciones`, { params });
    });
  }

  departamentos(direccionId: number): Observable<Departamento[]> {
    return this.cacheado(`departamentos:${direccionId}`, () => {
      const params = new HttpParams().set('direccion', direccionId);
      return this.http.get<Departamento[]>(`${this.base}/departamentos`, { params });
    });
  }

  tiposMovimiento(): Observable<TipoMovimiento[]> {
    return this.cacheado('tipos-movimiento', () =>
      this.http.get<TipoMovimiento[]>(`${this.base}/tipos-movimiento`),
    );
  }

  respuestas(): Observable<Respuesta[]> {
    return this.cacheado('respuestas', () => this.http.get<Respuesta[]>(`${this.base}/respuestas`));
  }

  motivosNoObligado(): Observable<MotivoNoObligado[]> {
    return this.cacheado('motivos-no-obligado', () =>
      this.http.get<MotivoNoObligado[]>(`${this.base}/motivos-no-obligado`),
    );
  }
}
