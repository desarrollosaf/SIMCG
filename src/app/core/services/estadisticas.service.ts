import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { leerErrorDeBlob } from './leer-error-blob';
import { ReporteGeneralSolicitud } from './reportes.service';

/** Declaraciones del rango que presentaron (con fecha de envío) y que no. */
export interface ConteoEnvio {
  presentaron: number;
  noPresentaron: number;
  total: number;
}

export interface ConteoMovimiento extends ConteoEnvio {
  /** 1 inicial, 2 inicial (reingreso), 3 modificación, 4 conclusión. */
  tipoMovimientoId: number;
}

/** Datos de las gráficas de «Estadísticas». */
export interface Estadisticas {
  fechaInicio: string;
  fechaFin: string;
  movimientos: ConteoMovimiento[];
  /** Suma de los cuatro movimientos de servidores obligados. */
  totalObligados: number;
  noObligados: ConteoEnvio;
  oficios: { preventivo: number; omiso: number };
}

@Injectable({ providedIn: 'root' })
export class EstadisticasService {
  private readonly http = inject(HttpClient);

  private readonly base = `${environment.apiUrl}/estadisticas`;

  /** Conteos de servidores por movimiento y de oficios en un rango de fechas. */
  estadisticas(fechaInicio: string, fechaFin: string): Observable<Estadisticas> {
    const params = new HttpParams().set('fecha_inicio', fechaInicio).set('fecha_fin', fechaFin);
    return this.http.get<Estadisticas>(this.base, { params });
  }

  /** Excel de las declaraciones del rango de las gráficas, con los mismos filtros del Reporte General. */
  excel(datos: ReporteGeneralSolicitud): Observable<HttpResponse<Blob>> {
    const params = new HttpParams()
      .set('dependencia', String(datos.dependencia))
      .set('fecha_inicio', datos.fechaInicio)
      .set('fecha_fin', datos.fechaFin)
      .set('tipo_movimiento_id', datos.tipoMovimientoId)
      .set('enviados', datos.enviados ? 1 : 0);
    return this.http
      .get(`${this.base}/excel`, { params, responseType: 'blob', observe: 'response' })
      .pipe(leerErrorDeBlob());
  }
}
