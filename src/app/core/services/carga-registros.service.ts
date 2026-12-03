import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface DatosFilaServidor {
  cargo: string | null;
  nivelCargo: string | null;
  dependencia: string | null;
  direccion: string | null;
  departamento: string | null;
  tipoMovimiento: string | null;
  /** aaaa-mm-dd */
  fechaMovimiento: string | null;
}

export interface FilaPrevisualizacionServidor {
  renglon: number;
  curp: string | null;
  nombre: string | null;
  /** alta = la CURP no está en el padrón; movimiento = ya existe. */
  accion: 'alta' | 'movimiento' | null;
  /** Motivos por los que el renglón no pasa. */
  errores: string[];
  /** El renglón pasa, pero conviene revisar estos puntos. */
  avisos: string[];
  /** Lo que se pudo leer del renglón (los campos ilegibles vienen null), aunque tenga errores. */
  datos: DatosFilaServidor | null;
  /** El único motivo por el que no pasa es que el movimiento ya está registrado. */
  yaRegistrado?: boolean;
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

export interface PrevisualizacionServidores {
  formato: 'csv' | 'xlsx';
  /** false si falta alguna columna obligatoria: hay que indicar cuál es. */
  listo: boolean;
  faltantes: string[];
  columnas: ColumnaArchivo[];
  campos: CampoCarga[];
  total: number;
  validas: number;
  conErrores: number;
  /** Renglones válidos con al menos un aviso. */
  conAvisos: number;
  /** Renglones cuyo movimiento ya está en la base (no cuentan en conErrores). */
  yaRegistradas?: number;
  altas: number;
  movimientos: number;
  filas: FilaPrevisualizacionServidor[];
}

/** Un archivo dentro del análisis de varios archivos. */
export interface PrevisualizacionArchivo extends Omit<PrevisualizacionServidores, 'formato'> {
  indice: number;
  nombre: string;
  /** Mensaje si el archivo no se pudo leer. */
  error: string | null;
  formato: 'csv' | 'xlsx';
}

export interface PrevisualizacionVarios {
  archivos: PrevisualizacionArchivo[];
  total: number;
  validas: number;
  conErrores: number;
  conAvisos: number;
  yaRegistradas?: number;
  altas: number;
  movimientos: number;
}

/** Renglones elegidos de un archivo (por su posición en la lista enviada). */
export interface SeleccionArchivo {
  archivo: number;
  renglones: number[];
}

export interface ResultadoCargaVarios {
  insertados: number;
  nuevos: number;
  actualizados: number;
  conAvisos: number;
  omitidos: number;
  fallidos: { archivo: string; renglon: number | null; mensaje: string }[];
}

@Injectable({ providedIn: 'root' })
export class CargaRegistrosService {
  private readonly http = inject(HttpClient);

  private readonly base = `${environment.apiUrl}/carga-registros`;

  /** Analiza varios archivos como un solo conjunto; `mapeos` va por posición del archivo. */
  previsualizarVarios(
    archivos: File[],
    mapeos: Record<number, Record<string, number | null>> = {},
  ): Observable<PrevisualizacionVarios> {
    return this.http.post<PrevisualizacionVarios>(
      `${this.base}/servidores/previsualizar-varios`,
      this.formularioVarios(archivos, mapeos),
    );
  }

  /** Registra los renglones elegidos de todos los archivos, en orden de fecha de movimiento. */
  confirmarVarios(
    archivos: File[],
    mapeos: Record<number, Record<string, number | null>>,
    seleccion: SeleccionArchivo[],
  ): Observable<ResultadoCargaVarios> {
    const datos = this.formularioVarios(archivos, mapeos);
    datos.append('seleccion', JSON.stringify(seleccion));
    return this.http.post<ResultadoCargaVarios>(`${this.base}/servidores/confirmar-varios`, datos);
  }

  private formularioVarios(
    archivos: File[],
    mapeos: Record<number, Record<string, number | null>>,
  ): FormData {
    const datos = new FormData();
    for (const archivo of archivos) datos.append('archivos', archivo);
    if (Object.keys(mapeos).length > 0) datos.append('mapeos', JSON.stringify(mapeos));
    return datos;
  }
}
