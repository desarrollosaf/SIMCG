import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** Esqueleto de una tabla mientras carga: un encabezado opcional y varias filas. */
@Component({
  selector: 'app-tabla-skeleton',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      class="tabla-skeleton"
      [attr.aria-busy]="etiqueta() ? 'true' : null"
      [attr.aria-label]="etiqueta() || null"
    >
      @if (encabezado()) {
        <div class="tabla-skeleton__header"></div>
      }
      @for (n of numeros(); track n) {
        <div class="tabla-skeleton__row"></div>
      }
    </div>
  `,
  styleUrl: './tabla-skeleton.scss',
})
export class TablaSkeleton {
  /** Texto para lectores de pantalla (también marca la región como ocupada). */
  readonly etiqueta = input('');
  readonly filas = input(6);
  readonly encabezado = input(true);

  protected readonly numeros = computed(() =>
    Array.from({ length: this.filas() }, (_, i) => i + 1),
  );
}
