import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { FilaReporte } from './fila-reporte';
import { leerErrorDeBlob } from './leer-error-blob';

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
  /** null = sin departamento registrado. */
  departamento: string | null;
  tipoMovimiento: string;
}

@Injectable({ providedIn: 'root' })
export class DeclaracionesService {
  private readonly http = inject(HttpClient);

  private readonly base = `${environment.apiUrl}/declaraciones`;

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
    return modo === 'fiscal' ? 'fiscal' : 'aclaraciones-fiscal';
  }
}
