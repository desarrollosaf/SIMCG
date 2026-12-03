import { ActivatedRouteSnapshot, ViewTransitionInfo } from '@angular/router';

/** Segmentos de la URL activa (sin query params), recorriendo el hijo primario de la ruta. */
export function segmentosDe(snapshot: ActivatedRouteSnapshot): string[] {
  const segmentos: string[] = [];
  let actual: ActivatedRouteSnapshot | null = snapshot.root;
  while (actual) {
    segmentos.push(...actual.url.map((s) => s.path));
    actual = actual.firstChild;
  }
  return segmentos;
}

/**
 * Una pantalla se identifica por grupo y hoja (p. ej. padron/servidores); los segmentos
 * siguientes son modales hijos (padron/servidores/12/editar).
 */
const pantallaDe = (segmentos: string[]) => segmentos.slice(0, 2).join('/');

/**
 * La transición de página solo aplica cuando cambia de pantalla. Abrir o cerrar un modal
 * hijo de la misma pantalla, o cambiar solo query params, no la anima.
 */
export function debeOmitirTransicion(desde: string[], hacia: string[]): boolean {
  return pantallaDe(desde) === pantallaDe(hacia);
}

/** Para `withViewTransitions({ onViewTransitionCreated })`. */
export function alCrearTransicion(info: ViewTransitionInfo): void {
  if (debeOmitirTransicion(segmentosDe(info.from), segmentosDe(info.to))) {
    info.transition.skipTransition();
  }
}
