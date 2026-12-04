import { WritableSignal } from '@angular/core';
import { ToastService } from '../../core/services/toast.service';

/** Valor de «TODAS LAS DEPENDENCIAS» en los filtros de dependencia. */
export const TODAS = 'TODAS';

/** Avisa que fallaron los catálogos: un solo aviso aunque fallen varios. */
export function avisarFalloCatalogo(
  conError: WritableSignal<boolean>,
  toast: ToastService,
  err: unknown,
): void {
  if (conError()) return;
  conError.set(true);
  toast.errorHttp(err, 'No se pudieron cargar los catálogos.');
}
