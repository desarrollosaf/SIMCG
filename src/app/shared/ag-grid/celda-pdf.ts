import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ICellRendererAngularComp } from 'ag-grid-angular';
import { ICellRendererParams } from 'ag-grid-community';
import { Observable } from 'rxjs';
import { ToastService } from '../../core/services/toast.service';
import { Icono } from '../icono/icono';
import { abrirPdf } from '../utils/descarga';

export type EstadoPdf = 'sin-envio' | 'sin-permiso' | 'disponible';

export interface CeldaPdfParams<T = unknown> extends ICellRendererParams<T> {
  /** Si la fila ya se envió y el rol puede ver los PDF. */
  estado: (fila: T) => EstadoPdf;
  /** Descarga el PDF de la declaración (pública o privada) de la fila. */
  pdf: (fila: T, privada: boolean) => Observable<Blob>;
  /** Solo el botón de la declaración pública (Libros de cierre, como el sistema anterior). */
  soloPublica?: boolean;
}

/** Texto de la columna PDF cuando no hay botones. */
export const TEXTO_SIN_PDF: Record<Exclude<EstadoPdf, 'disponible'>, string> = {
  'sin-envio': 'SIN ENVÍO',
  'sin-permiso': 'SIN PERMISO',
};

/** `declaracion-publica-123.pdf`, con el número de la declaración de la fila. */
function nombrePdf(fila: unknown, privada: boolean): string {
  const id = (fila as { id?: number }).id;
  return ['declaracion', privada ? 'privada' : 'publica', id].filter(Boolean).join('-') + '.pdf';
}

/** PDF de la declaración pública y PDF de la declaración privada, en una pestaña nueva. */
@Component({
  selector: 'app-celda-pdf',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icono],
  template: `
    @if (estado() === 'disponible') {
      <button
        type="button"
        class="btn btn--primary pdf"
        title="Declaración pública (PDF)"
        aria-label="Declaración pública (PDF)"
        [disabled]="generando() !== null"
        (click)="abrir(false)"
      >
        <app-icono nombre="documento" />
        <span>Pública</span>
      </button>
      @if (!soloPublica()) {
        <button
          type="button"
          class="btn btn--outline pdf"
          title="Declaración privada (PDF)"
          aria-label="Declaración privada (PDF)"
          [disabled]="generando() !== null"
          (click)="abrir(true)"
        >
          <app-icono nombre="candado" />
          <span>Privada</span>
        </button>
      }
    } @else {
      <span class="sin-pdf">{{ texto() }}</span>
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: row;
      align-items: center;
      gap: 0.4rem;
      height: 100%;
      min-width: 0;
    }

    /* Botones compactos: reutilizan .btn de styles.scss con menor altura. */
    .pdf {
      height: 26px;
      padding: 0 9px;
      gap: 0.35rem;
      font-size: 0.75rem;
      border-radius: 8px;
    }

    .pdf app-icono {
      font-size: 0.9rem;
    }

    .pdf:disabled {
      cursor: progress;
    }

    .sin-pdf {
      font-size: 0.78rem;
      color: var(--muted);
    }
  `,
})
export class CeldaPdf<T = unknown> implements ICellRendererAngularComp {
  private readonly toast = inject(ToastService);
  private params: CeldaPdfParams<T> | null = null;

  protected readonly estado = signal<EstadoPdf>('sin-envio');
  protected readonly soloPublica = signal(false);
  /** Mientras se genera un PDF (tarda unos segundos) los botones se bloquean. */
  protected readonly generando = signal<'publica' | 'privada' | null>(null);

  protected texto(): string {
    const estado = this.estado();
    return estado === 'disponible' ? '' : TEXTO_SIN_PDF[estado];
  }

  protected abrir(privada: boolean): void {
    const params = this.params;
    if (!params?.data || this.generando()) return;
    this.generando.set(privada ? 'privada' : 'publica');
    params.pdf(params.data, privada).subscribe({
      next: (blob) => {
        this.generando.set(null);
        abrirPdf(blob, nombrePdf(params.data, privada));
      },
      error: (err: unknown) => {
        this.generando.set(null);
        this.toast.errorHttp(err, 'No se pudo generar el PDF de la declaración.');
      },
    });
  }

  agInit(params: CeldaPdfParams<T>): void {
    this.refresh(params);
  }

  refresh(params: CeldaPdfParams<T>): boolean {
    this.params = params;
    this.soloPublica.set(params.soloPublica === true);
    this.estado.set(params.data ? params.estado(params.data) : 'sin-envio');
    return true;
  }
}
