import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

/** real: salen a los correos reales; pruebas: quedan en el buzón local; apagado: no sale nada. */
export type ModoEnvio = 'real' | 'pruebas' | 'apagado';

export interface ResumenDestinatarios {
  total: number;
  omitidosConclusion: number;
  modo: ModoEnvio;
}

export interface EstadoEnvio {
  id: string;
  estado: 'enviando' | 'terminado';
  encabezado: string;
  total: number;
  enviados: number;
  fallidos: number;
  errores: string[];
  modo: ModoEnvio;
  inicio: string;
  fin: string | null;
}

export interface DatosNotificacion {
  encabezado: string;
  dependencia: number;
  direccion?: number | null;
  mensaje: string;
  imagen?: File | null;
}

@Injectable({ providedIn: 'root' })
export class NotificacionesService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/notificaciones`;

  destinatarios(dependencia: number, direccion?: number | null): Observable<ResumenDestinatarios> {
    let params = new HttpParams().set('dependencia', dependencia);
    if (direccion) params = params.set('direccion', direccion);
    return this.http.get<ResumenDestinatarios>(`${this.base}/destinatarios`, { params });
  }

  enviar(datos: DatosNotificacion): Observable<EstadoEnvio> {
    const cuerpo = new FormData();
    cuerpo.append('encabezado', datos.encabezado);
    cuerpo.append('dependencia', String(datos.dependencia));
    if (datos.direccion) cuerpo.append('direccion', String(datos.direccion));
    cuerpo.append('mensaje', datos.mensaje);
    if (datos.imagen) cuerpo.append('imagen', datos.imagen, datos.imagen.name);
    return this.http.post<EstadoEnvio>(this.base, cuerpo);
  }

  estado(id: string): Observable<EstadoEnvio> {
    return this.http.get<EstadoEnvio>(`${this.base}/envios/${encodeURIComponent(id)}`);
  }
}
