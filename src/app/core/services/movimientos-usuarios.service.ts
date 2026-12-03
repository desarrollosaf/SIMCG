import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { leerErrorDeBlob } from './leer-error-blob';

/** Tipo de acción que se filtra en la pantalla. */
export type AccionAuditoria = 'cambios' | 'altas' | 'sesiones' | 'accesos' | 'documentos';

export interface CambioAuditado {
  /** Nombre legible del dato («Nivel del cargo»). */
  campo: string;
  /** null en altas (solo hay valor nuevo). */
  antes: string | null;
  /** null en bajas (solo hay valor anterior). */
  despues: string | null;
}

export interface SujetoAuditoria {
  id: number | null;
  nombre: string;
  curp: string | null;
}

/** Un movimiento de la bitácora (ya agrupado y traducido por el servidor). */
export interface FilaAuditoria {
  id: number;
  ids: number[];
  /** Fecha y hora del movimiento (ISO). */
  fecha: string | null;
  evento: string;
  accion: AccionAuditoria | null;
  usuarioId: number | null;
  usuario: string;
  nombre: string;
  primerApellido: string;
  /** «Ana Pérez cambió 2 datos de JUAN LÓPEZ GARCÍA». */
  frase: string;
  sujeto: SujetoAuditoria | null;
  cambios: CambioAuditado[];
  motivo: string | null;
  ip: string | null;
  /** Nombre del lugar según el catálogo («SAF», «Red interna», «Desconocido»). */
  lugar: string;
}

export interface AuditoriaPagina {
  total: number;
  filas: FilaAuditoria[];
}

export interface UsuarioAuditoria {
  id: number;
  nombre: string;
}

export interface LugarIp {
  id: number;
  nombre: string;
  /** IPv4 exacta o rango CIDR. */
  ipORango: string;
}

export type DatosLugarIp = Omit<LugarIp, 'id'>;

export interface FiltrosAuditoria {
  buscar?: string;
  /** YYYY-MM-DD */
  desde?: string;
  /** YYYY-MM-DD */
  hasta?: string;
  accion?: AccionAuditoria | '';
  usuarioId?: number | null;
  /** Servidor público afectado (nombre o CURP). */
  servidor?: string;
}

export interface ConsultaAuditoria extends FiltrosAuditoria {
  inicio: number;
  limite: number;
}

@Injectable({ providedIn: 'root' })
export class MovimientosUsuariosService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/movimientos-usuarios`;

  private filtros(consulta: FiltrosAuditoria): HttpParams {
    let params = new HttpParams();
    if (consulta.buscar) params = params.set('buscar', consulta.buscar);
    if (consulta.desde) params = params.set('desde', consulta.desde);
    if (consulta.hasta) params = params.set('hasta', consulta.hasta);
    if (consulta.accion) params = params.set('accion', consulta.accion);
    if (consulta.usuarioId) params = params.set('usuarioId', consulta.usuarioId);
    if (consulta.servidor) params = params.set('servidor', consulta.servidor);
    return params;
  }

  /** Bitácora de movimientos: paginación y filtros en el servidor (son decenas de miles). */
  listar(consulta: ConsultaAuditoria): Observable<AuditoriaPagina> {
    const params = this.filtros(consulta)
      .set('inicio', consulta.inicio)
      .set('limite', consulta.limite);
    return this.http.get<AuditoriaPagina>(this.base, { params });
  }

  /** Usuarios que tienen movimientos (para el filtro). */
  usuarios(): Observable<UsuarioAuditoria[]> {
    return this.http.get<UsuarioAuditoria[]>(`${this.base}/usuarios`);
  }

  /** Excel con todo lo que cumple los filtros (sin paginar). */
  excel(consulta: FiltrosAuditoria): Observable<HttpResponse<Blob>> {
    return this.http
      .get(`${this.base}/excel`, {
        params: this.filtros(consulta),
        responseType: 'blob',
        observe: 'response',
      })
      .pipe(leerErrorDeBlob());
  }

  // ---- Lugares de conexión (solo Administrador) ----

  lugares(): Observable<LugarIp[]> {
    return this.http.get<LugarIp[]>(`${this.base}/lugares`);
  }

  crearLugar(datos: DatosLugarIp): Observable<LugarIp> {
    return this.http.post<LugarIp>(`${this.base}/lugares`, datos);
  }

  actualizarLugar(id: number, datos: DatosLugarIp): Observable<LugarIp> {
    return this.http.put<LugarIp>(`${this.base}/lugares/${id}`, datos);
  }

  eliminarLugar(id: number): Observable<{ mensaje: string }> {
    return this.http.delete<{ mensaje: string }>(`${this.base}/lugares/${id}`);
  }
}
