import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { descargaBlob } from './descarga-archivo';

export interface UsuarioAcceso {
  id: number;
  nombre: string;
  curp: string | null;
  dependencia: string | null;
  direccion: string | null;
  departamento: string | null;
  email: string;
  roles: string[];
  verificacion: boolean;
}

export interface DarAcceso {
  curp: string;
  rol: string;
}

export type EstadoCandidato =
  'NO_EXISTE' | 'DADO_DE_BAJA' | 'SIN_CUENTA' | 'SIN_ACCESO' | 'CON_ACCESO';

/** Resultado de buscar por CURP a quién se le va a dar acceso. */
export interface Candidato {
  curp: string;
  estado: EstadoCandidato;
  servidor?: {
    id: number;
    nombreCompleto: string;
    rfc: string | null;
    dependencia: string | null;
    direccion: string | null;
    cargo: string | null;
  };
  // Solo cuando tiene cuenta en Declaranet.
  usuarioId?: number;
  correo?: string;
  rol?: string | null;
  esPropio?: boolean;
}

@Injectable({ providedIn: 'root' })
export class UsuariosService {
  private readonly http = inject(HttpClient);

  listar(): Observable<UsuarioAcceso[]> {
    return this.http.get<UsuarioAcceso[]>(`${environment.apiUrl}/usuarios`);
  }

  candidato(curp: string): Observable<Candidato> {
    return this.http.get<Candidato>(`${environment.apiUrl}/usuarios/candidato`, {
      params: { curp },
    });
  }

  darAcceso(datos: DarAcceso): Observable<UsuarioAcceso> {
    return this.http.post<UsuarioAcceso>(`${environment.apiUrl}/usuarios/acceso`, datos);
  }

  /** Ficha de registro de usuario (PDF); si no tiene folio, el backend lo crea. */
  ficha(id: number): Observable<Blob> {
    return descargaBlob(this.http, `${environment.apiUrl}/usuarios/${id}/ficha`);
  }

  baja(id: number): Observable<{ mensaje: string }> {
    return this.http.delete<{ mensaje: string }>(`${environment.apiUrl}/usuarios/${id}`);
  }
}
