import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { ICellRendererAngularComp } from 'ag-grid-angular';
import { ColDef, ICellRendererParams } from 'ag-grid-community';
import { Icono } from '../icono/icono';
import { AccionFila } from './menu-acciones';

export type { AccionFila } from './menu-acciones';

export interface AccionesCeldaParams<T> extends ICellRendererParams<T> {
  acciones: AccionFila<T>[];
}

// Ancho de un botón de acción más el espacio entre botones y el margen de la celda.
const ANCHO_BOTON = 38;
const ESPACIO = 6;
const MARGEN = 28;

/** Columna «Acciones» fija a la derecha, con encabezado centrado, sin orden ni redimensión. */
export function columnaAcciones<T>(acciones: AccionFila<T>[]): ColDef<T> {
  const n = Math.max(1, acciones.length);
  return {
    colId: 'acciones',
    headerName: 'Acciones',
    width: Math.max(96, n * ANCHO_BOTON + (n - 1) * ESPACIO + MARGEN),
    pinned: 'right',
    sortable: false,
    filter: false,
    resizable: false,
    suppressMovable: true,
    headerClass: 'ag-center-aligned-header',
    cellRenderer: AccionesCelda,
    cellRendererParams: { acciones },
  };
}

/** Celda de ag-grid con un botón de icono por acción (el nombre aparece al pasar el mouse). */
@Component({
  selector: 'app-acciones-celda',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icono],
  template: `
    @for (accion of visibles(); track accion.etiqueta) {
      <button
        type="button"
        class="accion"
        [class.accion--peligro]="accion.peligro"
        [attr.aria-label]="accion.etiqueta"
        [title]="accion.etiqueta"
        (click)="ejecutar(accion, $event)"
        (dblclick)="$event.stopPropagation()"
      >
        <app-icono [nombre]="accion.icono" />
      </button>
    }
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      height: 100%;
    }

    .accion {
      display: grid;
      place-items: center;
      width: 38px;
      height: 38px;
      padding: 0;
      border: 1px solid var(--border-strong);
      border-radius: 9px;
      background: var(--surface-2);
      color: var(--accent-text);
      font-size: 20px;
      cursor: pointer;
      transition:
        background 0.15s,
        border-color 0.15s,
        color 0.15s;

      &:hover,
      &:focus-visible {
        outline: none;
        background: var(--brand-primary-soft);
        border-color: var(--accent-text);
      }

      &--peligro {
        color: var(--brand-danger);

        &:hover,
        &:focus-visible {
          background: var(--danger-soft);
          border-color: var(--brand-danger);
        }
      }
    }
  `,
})
export class AccionesCelda<T = unknown> implements ICellRendererAngularComp {
  protected readonly acciones = signal<AccionFila<T>[]>([]);
  protected readonly fila = signal<T | undefined>(undefined);

  /** Acciones ofrecidas para la fila; las peligrosas siempre al final. */
  protected readonly visibles = computed(() => {
    const fila = this.fila() as T;
    const lista = this.acciones().filter((a) => a.visible?.(fila) ?? true);
    return [...lista.filter((a) => !a.peligro), ...lista.filter((a) => a.peligro)];
  });

  agInit(params: AccionesCeldaParams<T>): void {
    this.refresh(params);
  }

  refresh(params: AccionesCeldaParams<T>): boolean {
    this.acciones.set(params.acciones);
    this.fila.set(params.data);
    return true;
  }

  protected ejecutar(accion: AccionFila<T>, evento: Event): void {
    // Que el clic no seleccione ni abra el renglón.
    evento.stopPropagation();
    accion.ejecutar(this.fila() as T);
  }
}
