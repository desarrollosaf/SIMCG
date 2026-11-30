import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface FilaPrevisualizacionServidor {
  renglon: number;
  curp: string | null;
  nombre: string | null;
  errores: string[];
  accion?: 'alta' | 'movimiento' | null;
}

export interface ColumnaArchivo {
  indice: number;
  titulo: string;
}

/** Dato que el sistema necesita y la columna del archivo que lo trae (indice null = ninguna). */
export interface CampoCarga {
  clave: string;
  etiqueta: string;
  requerido: boolean;
  indice: number | null;
  automatico: boolean;
  sugerencia: number | null;
}

export type NivelAdscripcion = 'dependencia' | 'direccion' | 'departamento';

export type EstadoEquivalencia =
  'exacta' | 'guardada' | 'confirmada' | 'sugerida' | 'ambigua' | 'sin_coincidencia';

export interface OpcionCatalogo {
  id: number;
  nombre: string;
}

/** Texto del archivo (dependencia, dirección o departamento) y su opción del catálogo. */
export interface EquivalenciaCarga {
  nivel: NivelAdscripcion;
  clave: string;
  nombre: string;
  contexto: string;
  padre: string;
  renglones: number;
  estado: EstadoEquivalencia;
  /** Opción elegida o sugerida; 0 = sin dirección / sin departamento. */
  catalogoId: number | null;
  opciones: OpcionCatalogo[];
}

export interface EquivalenciaConfirmada {
  nivel: NivelAdscripcion;
  clave: string;
  nombre: string;
  contexto: string;
  catalogoId: number;
}

export interface ResumenEquivalencias {
  automaticas: number;
  confirmadas: number;
  porConfirmar: number;
}

/** Lo que el usuario decidió en la previsualización (se envía junto con el archivo). */
export interface OpcionesCargaServidores {
  mapeo?: Record<string, number | null>;
  equivalencias?: EquivalenciaConfirmada[];
}

export interface PrevisualizacionServidores {
  formato: 'csv' | 'xlsx';
  /** false si falta alguna columna obligatoria: hay que indicar cuál es. */
  listo: boolean;
  faltantes: string[];
  columnas: ColumnaArchivo[];
  campos: CampoCarga[];
  equivalencias: EquivalenciaCarga[];
  resumenEquivalencias: ResumenEquivalencias;
  total: number;
  validas: number;
  conErrores: number;
  filas: FilaPrevisualizacionServidor[];
}

export interface ResultadoCargaServidores {
  insertados: number;
  omitidos: number;
  nuevos?: number;
  actualizados?: number;
  fallidos?: { renglon: number; mensaje: string }[];
  equivalenciasGuardadas?: number;
}

export type EstadoNoObligado = 'aplicar' | 'ya_no_obligado' | 'error';

export interface FilaPrevisualizacionNoObligado {
  renglon: number;
  curp: string | null;
  nombre: string | null;
  tipoMovimiento: string | null;
  fechaMovimiento: string | null;
  estado: EstadoNoObligado;
  errores: string[];
}

export interface PrevisualizacionNoObligados {
  total: number;
  aplicables: number;
  omitidos: number;
  filas: FilaPrevisualizacionNoObligado[];
}

export interface ResultadoCargaNoObligados {
  actualizados: number;
  renglonesAplicados: number;
  omitidos: number;
}

@Injectable({ providedIn: 'root' })
export class CargasService {
  private readonly http = inject(HttpClient);

  private readonly base = `${environment.apiUrl}/cargas`;

  descargarLayoutServidores(): Observable<Blob> {
    return this.http.get(`${this.base}/servidores/layout`, { responseType: 'blob' });
  }

  previsualizarServidores(
    archivo: File,
    opciones?: OpcionesCargaServidores,
  ): Observable<PrevisualizacionServidores> {
    return this.http.post<PrevisualizacionServidores>(
      `${this.base}/servidores/previsualizar`,
      this.formulario(archivo, opciones),
    );
  }

  confirmarServidores(
    archivo: File,
    opciones?: OpcionesCargaServidores,
  ): Observable<ResultadoCargaServidores> {
    return this.http.post<ResultadoCargaServidores>(
      `${this.base}/servidores/confirmar`,
      this.formulario(archivo, opciones),
    );
  }

  descargarLayoutNoObligados(): Observable<Blob> {
    return this.http.get(`${this.base}/no-obligados/layout`, { responseType: 'blob' });
  }

  previsualizarNoObligados(archivo: File): Observable<PrevisualizacionNoObligados> {
    return this.http.post<PrevisualizacionNoObligados>(
      `${this.base}/no-obligados/previsualizar`,
      this.formulario(archivo),
    );
  }

  confirmarNoObligados(archivo: File): Observable<ResultadoCargaNoObligados> {
    return this.http.post<ResultadoCargaNoObligados>(
      `${this.base}/no-obligados/confirmar`,
      this.formulario(archivo),
    );
  }

  private formulario(archivo: File, opciones?: OpcionesCargaServidores): FormData {
    const datos = new FormData();
    datos.append('archivo', archivo);
    if (opciones?.mapeo) datos.append('mapeo', JSON.stringify(opciones.mapeo));
    if (opciones?.equivalencias) {
      datos.append('equivalencias', JSON.stringify(opciones.equivalencias));
    }
    return datos;
  }
}
