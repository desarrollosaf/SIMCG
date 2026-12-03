import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { FilaReporte } from './fila-reporte';
import { leerErrorDeBlob } from './leer-error-blob';

export type TipoReporteCorreo = 'PREVENTIVO' | 'REMISION';

export interface OficioOmisoSolicitud {
  declaracionId: number;
  folio: string;
  folioDadp: string;
  fechaOficio: string;
  fechaPadron: string;
  soporte: string;
}

export interface OficioPreventivoSolicitud {
  declaracionId: number;
  folio: string;
  fechaOficio: string;
}

@Injectable({ providedIn: 'root' })
export class DeteccionService {
  private readonly http = inject(HttpClient);

  private readonly base = `${environment.apiUrl}/deteccion`;

  omisos(fechaInicio: string, fechaFin: string): Observable<FilaReporte[]> {
    const params = new HttpParams().set('fecha_inicio', fechaInicio).set('fecha_fin', fechaFin);
    return this.http.get<FilaReporte[]>(`${this.base}/omisos`, { params });
  }

  preventivos(): Observable<FilaReporte[]> {
    return this.http.get<FilaReporte[]>(`${this.base}/preventivos`);
  }

  /** Número de oficio ya registrado para la declaración (remisión), o null. */
  oficioPrevioOmiso(declaracionId: number): Observable<{ noOficio: string | null }> {
    return this.http.get<{ noOficio: string | null }>(
      `${this.base}/omisos/${declaracionId}/oficio-previo`,
    );
  }

  oficioPrevioPreventivo(declaracionId: number): Observable<{ noOficio: string | null }> {
    return this.http.get<{ noOficio: string | null }>(
      `${this.base}/preventivos/${declaracionId}/oficio-previo`,
    );
  }

  generarOficioOmiso(datos: OficioOmisoSolicitud): Observable<Blob> {
    return this.http
      .post(`${this.base}/omisos/oficio`, datos, { responseType: 'blob' })
      .pipe(leerErrorDeBlob());
  }

  generarOficioPreventivo(datos: OficioPreventivoSolicitud): Observable<Blob> {
    return this.http
      .post(`${this.base}/preventivos/oficio`, datos, { responseType: 'blob' })
      .pipe(leerErrorDeBlob());
  }

  /** Si los correos llegan al destinatario real o se quedan en desarrollo (Mailpit / log). */
  modoEnvios(): Observable<{ habilitados: boolean; capturados: boolean }> {
    return this.http.get<{ habilitados: boolean; capturados: boolean }>(`${this.base}/envios/modo`);
  }

  enviarCorreoPreventivo(
    declaracionId: number,
  ): Observable<{ ok: boolean; simulado?: boolean; capturado?: boolean }> {
    return this.http.post<{ ok: boolean; simulado?: boolean; capturado?: boolean }>(
      `${this.base}/preventivos/${declaracionId}/correo`,
      {},
    );
  }

  excelCorreos(
    tipo: TipoReporteCorreo,
    fechaInicio: string,
    fechaFin: string,
  ): Observable<HttpResponse<Blob>> {
    const params = new HttpParams()
      .set('tipo', tipo)
      .set('fecha_inicio', fechaInicio)
      .set('fecha_fin', fechaFin);
    return this.http
      .get(`${this.base}/correos/excel`, { params, responseType: 'blob', observe: 'response' })
      .pipe(leerErrorDeBlob());
  }
}
