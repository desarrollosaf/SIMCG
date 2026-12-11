import { computed, Injectable, signal } from '@angular/core';

/** Cuántos archivos (PDF, Excel) se están generando, para avisarlo en pantalla. */
@Injectable({ providedIn: 'root' })
export class GenerandoService {
  private readonly pendientes = signal(0);
  readonly activo = computed(() => this.pendientes() > 0);

  inicia(): void {
    this.pendientes.update((n) => n + 1);
  }

  termina(): void {
    this.pendientes.update((n) => Math.max(0, n - 1));
  }
}
