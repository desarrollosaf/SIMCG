import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface DatosFilaServidor {
  cargo: string;
  nivelCargo: string;
  dependencia: string | null;
  direccion: string | null;
  departamento: string | null;
  tipoMovimiento: string;
  /** aaaa-mm-dd */
  fechaMovimiento: string;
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
  /** Datos tal como se guardarían (null si el renglón tiene errores). */
  datos: DatosFilaServidor | null;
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

/** Lo que el usuario decidió en la previsualización (se envía junto con el archivo). */
export interface OpcionesCargaServidores {
  mapeo?: Record<string, number | null>;
  /** Renglones a importar (solo al confirmar); si no se envía, todos los válidos. */
  renglones?: number[];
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
  altas: number;
  movimientos: number;
  filas: FilaPrevisualizacionServidor[];
}

export interface ResultadoCargaServidores {
  insertados: number;
  nuevos: number;
  actualizados: number;
  conAvisos: number;
  omitidos: number;
  fallidos: { renglon: number; mensaje: string }[];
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

  private formularioVarios(
    archivos: File[],
    mapeos: Record<number, Record<string, number | null>>,
  ): FormData {
    const datos = new FormData();
    for (const archivo of archivos) datos.append('archivos', archivo);
    if (Object.keys(mapeos).length > 0) datos.append('mapeos', JSON.stringify(mapeos));
    return datos;
  }

  private formulario(archivo: File, opciones?: OpcionesCargaServidores): FormData {
    const datos = new FormData();
    datos.append('archivo', archivo);
    if (opciones?.mapeo) datos.append('mapeo', JSON.stringify(opciones.mapeo));
    if (opciones?.renglones) datos.append('renglones', JSON.stringify(opciones.renglones));
    return datos;
  }
}
