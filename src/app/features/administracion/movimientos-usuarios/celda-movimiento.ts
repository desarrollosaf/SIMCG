import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ICellRendererAngularComp } from 'ag-grid-angular';
import { ICellRendererParams } from 'ag-grid-community';
import { FilaAuditoria } from '../../../core/services/movimientos-usuarios.service';
import { MovimientoDetalle } from './movimiento-detalle';

/** Celda de ag-grid con el movimiento completo; la columna usa autoHeight. */
@Component({
  selector: 'app-celda-movimiento',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MovimientoDetalle],
  template: `
    @if (fila(); as f) {
      <app-movimiento-detalle [fila]="f" />
    }
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
      text-align: center;
    }
  `,
})
export class CeldaMovimiento implements ICellRendererAngularComp {
  protected readonly fila = signal<FilaAuditoria | null>(null);

  agInit(params: ICellRendererParams<FilaAuditoria>): void {
    this.refresh(params);
  }

  refresh(params: ICellRendererParams<FilaAuditoria>): boolean {
    this.fila.set(params.data ?? null);
    return true;
  }
}
