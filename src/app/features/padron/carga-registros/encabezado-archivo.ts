import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ICellRendererAngularComp } from 'ag-grid-angular';
import { ICellRendererParams } from 'ag-grid-community';

export interface ResumenGrupo {
  total: number;
  pasan: number;
  conAvisos: number;
  noPasan: number;
  yaRegistradas: number;
  colapsado: boolean;
}

export interface EncabezadoArchivoParams extends ICellRendererParams {
  /** Expande o colapsa el archivo indicado. */
  alternar: (archivoId: number) => void;
}

/** Encabezado de grupo (a todo lo ancho) con el nombre del archivo y sus conteos. */
@Component({
  selector: 'app-encabezado-archivo',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="grupo"
      role="button"
      tabindex="0"
      [attr.aria-expanded]="!resumen().colapsado"
      [attr.aria-label]="
        (resumen().colapsado ? 'Expandir ' : 'Colapsar ') +
        nombre() +
        ', ' +
        resumen().total +
        ' filas'
      "
      (click)="alternar()"
      (keydown.enter)="alternar(); $event.preventDefault()"
      (keydown.space)="alternar(); $event.preventDefault()"
    >
      <svg
        class="chevron"
        [class.chevron--cerrado]="resumen().colapsado"
        viewBox="0 0 24 24"
        aria-hidden="true"
      >
        <path
          d="M6 9l6 6 6-6"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
      <span class="nombre" [title]="nombre()">{{ nombre() }}</span>
      <span class="conteos">
        <span class="pastilla"
          >{{ resumen().total }} {{ resumen().total === 1 ? 'fila' : 'filas' }}</span
        >
        <span class="pastilla pastilla--ok"
          >{{ resumen().pasan }} {{ resumen().pasan === 1 ? 'pasa' : 'pasan' }}</span
        >
        @if (resumen().conAvisos > 0) {
          <span class="pastilla pastilla--aviso">{{ resumen().conAvisos }} con avisos</span>
        }
        @if (resumen().yaRegistradas > 0) {
          <span class="pastilla"
            >{{ resumen().yaRegistradas }}
            {{ resumen().yaRegistradas === 1 ? 'ya registrado' : 'ya registrados' }}</span
          >
        }
        @if (resumen().noPasan > 0) {
          <span class="pastilla pastilla--error"
            >{{ resumen().noPasan }} no {{ resumen().noPasan === 1 ? 'pasa' : 'pasan' }}</span
          >
        }
      </span>
    </div>
  `,
  styles: `
    :host {
      display: block;
      height: 100%;
    }

    .grupo {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      height: 100%;
      padding: 0 0.75rem;
      background: var(--surface-2);
      border-top: 2px solid var(--brand-primary);
      color: var(--brand-ink);
      cursor: pointer;
      outline: none;
      user-select: none;
    }

    .grupo:hover {
      background: var(--hover);
    }

    .grupo:focus-visible {
      box-shadow: inset 0 0 0 2px var(--brand-primary);
    }

    .chevron {
      flex-shrink: 0;
      width: 18px;
      height: 18px;
      color: var(--accent-text);
      transition: transform 0.15s;
    }

    .chevron--cerrado {
      transform: rotate(-90deg);
    }

    .nombre {
      min-width: 0;
      white-space: normal;
      overflow-wrap: anywhere;
      font-size: 0.88rem;
      font-weight: 700;
    }

    .conteos {
      display: flex;
      flex-wrap: nowrap;
      gap: 0.35rem;
      margin-left: auto;
    }

    .pastilla {
      padding: 0.1rem 0.6rem;
      border-radius: 999px;
      background: var(--surface);
      color: var(--brand-ink);
      font-size: 0.75rem;
      font-weight: 700;
      white-space: nowrap;
    }

    .pastilla--ok {
      background: var(--success-bg);
      color: var(--success-ink);
    }

    .pastilla--aviso {
      background: var(--warning-bg);
      color: var(--warning-ink);
    }

    .pastilla--error {
      background: var(--danger-soft);
      color: var(--brand-danger);
    }

    @media (max-width: 640px) {
      .conteos .pastilla:not(.pastilla--error) {
        display: none;
      }
    }
  `,
})
export class EncabezadoArchivo implements ICellRendererAngularComp {
  protected readonly nombre = signal('');
  protected readonly resumen = signal<ResumenGrupo>({
    total: 0,
    pasan: 0,
    conAvisos: 0,
    noPasan: 0,
    yaRegistradas: 0,
    colapsado: false,
  });
  private archivoId = 0;
  private cambiar: ((archivoId: number) => void) | null = null;

  agInit(params: EncabezadoArchivoParams): void {
    this.refresh(params);
  }

  refresh(params: EncabezadoArchivoParams): boolean {
    const d = params.data as { archivo: string; archivoId: number; grupo: ResumenGrupo };
    this.nombre.set(d.archivo);
    this.resumen.set(d.grupo);
    this.archivoId = d.archivoId;
    this.cambiar = params.alternar;
    return true;
  }

  protected alternar(): void {
    this.cambiar?.(this.archivoId);
  }
}
