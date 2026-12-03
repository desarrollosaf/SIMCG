import { Component } from '@angular/core';
import { ICellRendererAngularComp } from 'ag-grid-angular';
import { ICellRendererParams } from 'ag-grid-community';
import { ActaCierre, ArchivoActa, TipoLibro } from '../../../core/services/libros-cierre.service';
import { FileUpload } from '../../../shared/file-upload/file-upload';

/** Fila del grid de actas: el acta más el estado de la subida en curso. */
export interface FilaActa extends ActaCierre {
  etiqueta: string;
  archivo: File | null;
  guardandoEsta: boolean;
  bloqueado: boolean;
}

export interface CeldaDescargaParams extends ICellRendererParams<FilaActa> {
  descargar: (acta: FilaActa, archivo: ArchivoActa) => void;
}

export interface CeldaSubidaParams extends ICellRendererParams<FilaActa> {
  extensiones: readonly string[];
  maxBytes: number;
  elegirArchivo: (tipo: TipoLibro, archivo: File | null) => void;
  guardar: (acta: FilaActa) => void;
}

const ESTILOS_ENLACE = `
  :host {
    display: flex;
    align-items: center;
    height: 100%;
  }

  .enlace {
    padding: 0;
    border: none;
    background: none;
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--accent-text);
    text-align: left;
    text-decoration: underline;
    cursor: pointer;
    word-break: break-all;

    &:focus-visible {
      outline: 2px solid var(--brand-primary);
      outline-offset: 2px;
    }
  }

  .tenue {
    color: var(--brand-muted);
    font-size: 0.88rem;
  }
`;

@Component({
  selector: 'app-celda-acta',
  standalone: true,
  template: `
    @if (fila?.tieneActa) {
      <button type="button" class="enlace" (click)="descargar()">
        {{ fila?.nombreActa ?? 'Descargar acta' }}
      </button>
    } @else {
      <span class="tenue">Sin acta</span>
    }
  `,
  styles: [ESTILOS_ENLACE],
})
export class CeldaActa implements ICellRendererAngularComp {
  protected fila: FilaActa | undefined;
  private params!: CeldaDescargaParams;

  agInit(params: CeldaDescargaParams): void {
    this.params = params;
    this.fila = params.data;
  }

  refresh(params: CeldaDescargaParams): boolean {
    this.agInit(params);
    return true;
  }

  protected descargar(): void {
    if (this.fila) this.params.descargar(this.fila, 'acta');
  }
}

@Component({
  selector: 'app-celda-soporte',
  standalone: true,
  template: `
    @if (fila?.tieneSoporte || fila?.tieneActa) {
      <button type="button" class="enlace" (click)="descargar()">Descargar soporte</button>
    } @else {
      <span class="tenue">—</span>
    }
  `,
  styles: [ESTILOS_ENLACE],
})
export class CeldaSoporte implements ICellRendererAngularComp {
  protected fila: FilaActa | undefined;
  private params!: CeldaDescargaParams;

  agInit(params: CeldaDescargaParams): void {
    this.params = params;
    this.fila = params.data;
  }

  refresh(params: CeldaDescargaParams): boolean {
    this.agInit(params);
    return true;
  }

  protected descargar(): void {
    if (this.fila) this.params.descargar(this.fila, 'soporte');
  }
}

@Component({
  selector: 'app-celda-subida-acta',
  standalone: true,
  imports: [FileUpload],
  template: `
    @if (fila; as f) {
      <div class="subida">
        <app-file-upload
          [archivo]="f.archivo"
          [extensiones]="params.extensiones"
          [maxBytes]="params.maxBytes"
          [deshabilitado]="f.bloqueado"
          etiqueta="Elegir archivo"
          (archivoChange)="params.elegirArchivo(f.tipo, $event)"
        />
        <button
          type="button"
          class="btn btn--primary"
          [disabled]="!f.archivo || f.bloqueado"
          (click)="params.guardar(f)"
        >
          {{ f.guardandoEsta ? 'Guardando…' : 'Guardar' }}
        </button>
      </div>
    }
  `,
  styles: [
    `
      :host {
        display: block;
        width: 100%;
      }

      .subida {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        padding-block: 0.5rem;
        min-width: 220px;
      }

      .btn {
        align-self: flex-start;
        height: 36px;
        padding: 0 1rem;
        font-size: 0.82rem;
      }
    `,
  ],
})
export class CeldaSubidaActa implements ICellRendererAngularComp {
  protected fila: FilaActa | undefined;
  protected params!: CeldaSubidaParams;

  agInit(params: CeldaSubidaParams): void {
    this.params = params;
    this.fila = params.data;
  }

  refresh(params: CeldaSubidaParams): boolean {
    this.agInit(params);
    return true;
  }
}
