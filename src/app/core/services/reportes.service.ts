import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { FilaReporte } from './fila-reporte';
import { leerErrorDeBlob } from './leer-error-blob';

/** Servidor público de la lista «Situación por servidor público». */
export interface ServidorSituacion {
  id: number;
  nombre: string;
  primerApellido: string;
  segundoApellido: string | null;
  curp: string | null;
  dependencia: string;
  /** null = sin dirección registrada. */
  direccion: string | null;
  /** null = sin departamento registrado. */
  departamento: string | null;
}

export interface ReporteNoObligadosSolicitud {
  /** Id de la dependencia o 'TODAS'. */
  dependencia: number | 'TODAS';
  fechaInicio: string;
  fechaFin: string;
  tipoMovimientoId: number;
}

export interface ReporteGeneralSolicitud extends ReporteNoObligadosSolicitud {
  enviados: boolean;
}

export interface ReporteDependenciasSolicitud {
  /** Id de la dependencia o 'TODAS'. */
  dependencia: number | 'TODAS';
  fechaInicio: string;
  fechaFin: string;
  /** Id del movimiento (1 a 4) o 'TODOS'. */
  movimiento: number | 'TODOS';
}

/** Una fila de «Situación de dependencias»: una dependencia en un movimiento. */
export interface FilaDependencia {
  dependenciaId: number;
  dependencia: string;
  tipoMovimientoId: number;
  movimiento: string;
  /** Enviado + sin envío. */
  total: number;
  fechaInicio: string;
  fechaFin: string;
  enviado: number;
  sinEnvio: number;
}

export interface ReporteDependencias {
  filas: FilaDependencia[];
  total: number;
  totalEnviados: number;
  totalSinEnvio: number;
}

@Injectable({ providedIn: 'root' })
export class ReportesService {
  private readonly http = inject(HttpClient);

  private readonly base = `${environment.apiUrl}/reportes`;

  /** Padrón: todas las declaraciones obligadas (sin intereses) con su estado. */
  padron(): Observable<FilaReporte[]> {
    return this.http.get<FilaReporte[]>(`${this.base}/situacion-padron`);
  }

  /** Resumen de enviados y sin envío por dependencia y movimiento. */
  dependencias(datos: ReporteDependenciasSolicitud): Observable<ReporteDependencias> {
    const params = new HttpParams()
      .set('dependencia', String(datos.dependencia))
      .set('fecha_inicio', datos.fechaInicio)
      .set('fecha_fin', datos.fechaFin)
      .set('movimiento', String(datos.movimiento));
    return this.http.get<ReporteDependencias>(`${this.base}/situacion-dependencia`, { params });
  }

  /** Servidores vigentes para elegir a quién generar el PDF individual. */
  servidoresSituacion(): Observable<ServidorSituacion[]> {
    return this.http.get<ServidorSituacion[]>(`${this.base}/situacion-servidor/servidores`);
  }

  /** PDF individual del servidor; la documentación soporte viaja en el cuerpo, no en la URL. */
  pdfSituacionServidor(servidorId: number, observaciones: string): Observable<Blob> {
    return this.http
      .post(
        `${this.base}/situacion-servidor/${servidorId}/pdf`,
        { observaciones },
        { responseType: 'blob' },
      )
      .pipe(leerErrorDeBlob());
  }

  excelGeneral(datos: ReporteGeneralSolicitud): Observable<HttpResponse<Blob>> {
    return this.excelDeclaraciones(
      'general',
      this.paramsNoObligados(datos).set('enviados', datos.enviados ? 1 : 0),
    );
  }

  excelNoObligados(datos: ReporteNoObligadosSolicitud): Observable<HttpResponse<Blob>> {
    return this.excelDeclaraciones('no-obligados', this.paramsNoObligados(datos));
  }

  private paramsNoObligados(datos: ReporteNoObligadosSolicitud): HttpParams {
    return new HttpParams()
      .set('dependencia', String(datos.dependencia))
      .set('fecha_inicio', datos.fechaInicio)
      .set('fecha_fin', datos.fechaFin)
      .set('tipo_movimiento_id', datos.tipoMovimientoId);
  }

  private excelDeclaraciones(ruta: string, params: HttpParams): Observable<HttpResponse<Blob>> {
    return this.http
      .get(`${this.base}/${ruta}/excel`, { params, responseType: 'blob', observe: 'response' })
      .pipe(leerErrorDeBlob());
  }
}
