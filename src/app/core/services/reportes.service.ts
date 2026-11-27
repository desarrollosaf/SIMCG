import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable, OperatorFunction, catchError, from, switchMap, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface FilaReporte {
  /** Id de la declaración. */
  id: number;
  servidorId: number;
  nombre: string;
  primerApellido: string;
  segundoApellido: string | null;
  curp: string | null;
  cargo: string;
  dependencia: string;
  direccion: string;
  departamento: string;
  tipoMovimientoId: number;
  tipoMovimiento: string;
  fechaDeclaracion: string;
  fechaEnvio: string | null;
  estatus: string;
}

/**
 * Fila de «Comprobante Fiscal»: una declaración con su documento. `documentoId` es el
 * id del documento del SAT (fiscal) o de la aclaración (aclaraciones); null = sin documento.
 */
export interface FilaFiscal extends FilaReporte {
  documentoId: number | null;
}

/** Los dos reportes de comprobante fiscal comparten pantalla, columnas y Excel. */
export type ModoFiscal = 'fiscal' | 'aclaraciones';

/** Una fila de «Consulta de Aclaraciones». */
export interface FilaAclaracion {
  /** Id de la declaración (para abrir su PDF). */
  id: number;
  servidorId: number;
  nombre: string;
  primerApellido: string;
  segundoApellido: string | null;
  curp: string | null;
  cargo: string;
  dependencia: string;
  /** null = sin dirección registrada. */
  direccion: string | null;
  tipoMovimiento: string;
}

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
}

export type TipoReporteCorreo = 'PREVENTIVO' | 'REMISION';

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

/**
 * Con responseType blob, un error JSON del servidor llega como Blob: se vuelve a
 * leer para que `ToastService.errorHttp` encuentre el mensaje.
 */
export function leerErrorDeBlob<T>(): OperatorFunction<T, T> {
  return catchError((err: unknown) => {
    if (!(err instanceof HttpErrorResponse) || !(err.error instanceof Blob)) {
      return throwError(() => err);
    }
    return from(err.error.text()).pipe(
      switchMap((texto) => {
        let cuerpo: unknown = null;
        try {
          cuerpo = JSON.parse(texto);
        } catch {
          /* el cuerpo no era JSON: se deja vacío */
        }
        return throwError(
          () =>
            new HttpErrorResponse({
              error: cuerpo,
              status: err.status,
              statusText: err.statusText,
              url: err.url ?? undefined,
              headers: err.headers,
            }),
        );
      }),
    );
  });
}

@Injectable({ providedIn: 'root' })
export class ReportesService {
  private readonly http = inject(HttpClient);

  private readonly base = `${environment.apiUrl}/reportes`;

  omisos(fechaInicio: string, fechaFin: string): Observable<FilaReporte[]> {
    const params = new HttpParams().set('fecha_inicio', fechaInicio).set('fecha_fin', fechaFin);
    return this.http.get<FilaReporte[]>(`${this.base}/omisos`, { params });
  }

  /** Padrón: todas las declaraciones obligadas (sin intereses) con su estado. */
  padron(): Observable<FilaReporte[]> {
    return this.http.get<FilaReporte[]>(`${this.base}/padron`);
  }

  /** Declaraciones con aclaración enviada por el servidor público. */
  aclaraciones(): Observable<FilaAclaracion[]> {
    return this.http.get<FilaAclaracion[]>(`${this.base}/aclaraciones`);
  }

  /** Declaraciones con documento del SAT pendiente de evidencia (modo fiscal) o con aclaración. */
  fiscal(modo: ModoFiscal): Observable<FilaFiscal[]> {
    return this.http.get<FilaFiscal[]>(`${this.base}/${this.rutaFiscal(modo)}`);
  }

  excelFiscal(modo: ModoFiscal): Observable<HttpResponse<Blob>> {
    return this.http
      .get(`${this.base}/${this.rutaFiscal(modo)}/excel`, {
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(leerErrorDeBlob());
  }

  /** PDF del documento en Declaranet; el servidor lo pide y lo pasa tal cual. */
  documentoFiscal(modo: ModoFiscal, documentoId: number): Observable<Blob> {
    return this.http
      .get(`${this.base}/${this.rutaFiscal(modo)}/documento/${documentoId}`, {
        responseType: 'blob',
      })
      .pipe(leerErrorDeBlob());
  }

  private rutaFiscal(modo: ModoFiscal): string {
    return modo === 'fiscal' ? 'fiscal' : 'fiscal/aclaraciones';
  }

  /** Resumen de enviados y sin envío por dependencia y movimiento. */
  dependencias(datos: ReporteDependenciasSolicitud): Observable<ReporteDependencias> {
    const params = new HttpParams()
      .set('dependencia', String(datos.dependencia))
      .set('fecha_inicio', datos.fechaInicio)
      .set('fecha_fin', datos.fechaFin)
      .set('movimiento', String(datos.movimiento));
    return this.http.get<ReporteDependencias>(`${this.base}/dependencias`, { params });
  }

  /** Conteos de servidores por movimiento y de oficios en un rango de fechas. */
  estadisticas(fechaInicio: string, fechaFin: string): Observable<Estadisticas> {
    const params = new HttpParams().set('fecha_inicio', fechaInicio).set('fecha_fin', fechaFin);
    return this.http.get<Estadisticas>(`${this.base}/estadisticas`, { params });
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
