import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { descargaArchivo } from './descarga-archivo';

export type TipoLibro = 'inicial' | 'modificacion' | 'conclusion';

export interface ResumenTipo {
  total: number;
  fiscal: number;
  aclaraciones: number;
}

export interface ResumenLibros {
  anio: number;
  inicial: ResumenTipo;
  modificacion: ResumenTipo;
  conclusion: ResumenTipo;
}

export interface DeclaracionLibro {
  id: number;
  servidorId: number;
  /** null cuando el servidor público ya no existe en el padrón (SIN REGISTRO). */
  nombre: string | null;
  cargo: string | null;
  curp: string | null;
  dependencia: string | null;
  direccion: string | null;
  departamento: string | null;
  tipoMovimiento: string | null;
  fechaEnvio: string;
}

export interface DeclaracionesPagina {
  total: number;
  filas: DeclaracionLibro[];
}

export type ColumnaOrdenLibro = 'fecha' | 'movimiento';

export interface ConsultaDeclaraciones {
  anio: number;
  tipo: TipoLibro;
  buscar: string;
  ordenar?: ColumnaOrdenLibro;
  sentido?: 'asc' | 'desc';
  inicio: number;
  limite: number;
}

export interface ActaCierre {
  tipo: TipoLibro;
  tipoMovimientoId: number;
  id: number | null;
  anio: number;
  tieneActa: boolean;
  nombreActa: string | null;
  tieneSoporte: boolean;
  actualizado: string | null;
}

export type ArchivoActa = 'acta' | 'soporte';

@Injectable({ providedIn: 'root' })
export class LibrosCierreService {
  private readonly http = inject(HttpClient);

  private readonly base = `${environment.apiUrl}/libros-cierre`;

  anios(): Observable<number[]> {
    return this.http.get<number[]>(`${this.base}/anios`);
  }

  resumen(anio: number): Observable<ResumenLibros> {
    return this.http.get<ResumenLibros>(`${this.base}/resumen`, {
      params: new HttpParams().set('anio', anio),
    });
  }

  declaraciones(consulta: ConsultaDeclaraciones): Observable<DeclaracionesPagina> {
    let params = new HttpParams()
      .set('anio', consulta.anio)
      .set('tipo', consulta.tipo)
      .set('inicio', consulta.inicio)
      .set('limite', consulta.limite);
    if (consulta.buscar) params = params.set('buscar', consulta.buscar);
    if (consulta.ordenar) {
      params = params.set('ordenar', consulta.ordenar).set('sentido', consulta.sentido ?? 'asc');
    }
    return this.http.get<DeclaracionesPagina>(`${this.base}/declaraciones`, { params });
  }

  actas(anio: number): Observable<ActaCierre[]> {
    return this.http.get<ActaCierre[]>(`${this.base}/actas`, {
      params: new HttpParams().set('anio', anio),
    });
  }

  guardarActa(archivo: File, anio: number, tipo: TipoLibro): Observable<ActaCierre> {
    const datos = new FormData();
    datos.append('archivo', archivo);
    datos.append('anio', String(anio));
    datos.append('tipo', tipo);
    return this.http.post<ActaCierre>(`${this.base}/actas`, datos);
  }

  descargarArchivo(id: number, archivo: ArchivoActa): Observable<HttpResponse<Blob>> {
    return descargaArchivo(this.http, `${this.base}/actas/${id}/${archivo}`);
  }
}
