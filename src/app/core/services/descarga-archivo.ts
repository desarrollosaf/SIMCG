import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { leerErrorDeBlob } from './leer-error-blob';

/** GET de un archivo con su respuesta completa (para leer el nombre del encabezado). */
export function descargaArchivo(
  http: HttpClient,
  url: string,
  params?: HttpParams,
): Observable<HttpResponse<Blob>> {
  return http
    .get(url, { params, responseType: 'blob', observe: 'response' })
    .pipe(leerErrorDeBlob());
}

/** GET de un archivo (PDF, etc.) como Blob; los errores del servidor se leen del cuerpo. */
export function descargaBlob(http: HttpClient, url: string): Observable<Blob> {
  return http.get(url, { responseType: 'blob' }).pipe(leerErrorDeBlob());
}
