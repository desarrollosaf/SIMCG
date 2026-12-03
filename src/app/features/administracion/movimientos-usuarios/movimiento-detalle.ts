import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FilaAuditoria } from '../../../core/services/movimientos-usuarios.service';
import { fraseMovimiento, textoCambio } from './movimientos-usuarios-presentacion';

/**
 * Cómo se lee un movimiento de la bitácora: la frase («Ana Pérez cambió 2 datos de…»), la CURP
 * del servidor público y, debajo, cada cambio. Nunca se corta con «…»: todo envuelve.
 */
@Component({
  selector: 'app-movimiento-detalle',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="frase">{{ frase() }}</p>
    @if (fila().sujeto?.curp; as curp) {
      <p class="curp">CURP: {{ curp }}</p>
    }
    @if (fila().cambios.length) {
      <ul class="cambios" aria-label="Cambios del movimiento">
        @for (c of fila().cambios; track c.campo) {
          <li>{{ texto(c) }}</li>
        }
      </ul>
    }
    @if (fila().motivo; as motivo) {
      <p class="motivo">Motivo: {{ motivo }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
      padding: 8px 0;
      line-height: 1.3;
      overflow-wrap: anywhere;
      user-select: text;
    }

    p,
    ul {
      margin: 0;
    }

    .frase {
      font-weight: 600;
      font-size: 0.86rem;
      color: var(--ink);
    }

    .curp {
      font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
      font-size: 0.74rem;
      letter-spacing: 0.02em;
      color: var(--muted);
    }

    .cambios {
      padding: 0;
      margin-top: 0.25rem;
      list-style: none;
      font-size: 0.78rem;
      color: var(--ink);

      li {
        padding: 1px 0;
      }
    }

    .motivo {
      margin-top: 0.25rem;
      font-size: 0.78rem;
      font-style: italic;
      color: var(--muted);
    }
  `,
})
export class MovimientoDetalle {
  readonly fila = input.required<FilaAuditoria>();

  protected readonly texto = textoCambio;

  protected frase(): string {
    return fraseMovimiento(this.fila());
  }
}
