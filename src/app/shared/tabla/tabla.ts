import { BreakpointObserver } from '@angular/cdk/layout';
import { DestroyRef, Signal, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { CONSULTA_MEDIA } from '../ag-grid/columnas-medias';

/** Tamaños de página que ofrece el paginador. */
export const TAMANOS_PAGINA = [10, 20, 50, 100];

/** Hasta 767 px las tablas se ven como tarjetas. */
export const CONSULTA_MOVIL = '(max-width: 767.98px)';

/** Milisegundos que se espera tras la última tecla antes de filtrar. */
export const ESPERA_BUSQUEDA_MS = 300;

/** El orden lo hace el componente sobre todas las filas; el grid no debe reordenar la página. */
export const SIN_ORDEN_LOCAL = () => 0;

/** Señal que indica si la pantalla cumple la consulta de medios. Se llama al construir. */
export function coincideConsulta(consulta: string): Signal<boolean> {
  return toSignal(
    inject(BreakpointObserver)
      .observe(consulta)
      .pipe(map((r) => r.matches)),
    { initialValue: false },
  );
}

/** True en pantallas de teléfono (se muestran tarjetas en vez de tabla). */
export const esMovil = (): Signal<boolean> => coincideConsulta(CONSULTA_MOVIL);

/** True entre 768 y 1100 px (se ocultan columnas secundarias). */
export const esMedio = (): Signal<boolean> => coincideConsulta(CONSULTA_MEDIA);

/**
 * Busca tras una pausa al escribir (como la lista de servidores públicos). El temporizador
 * pendiente se cancela al destruir el componente. Se llama al construir.
 */
export function crearBusquedaConEspera(alAplicar: (texto: string) => void) {
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  const cancelar = (): void => {
    clearTimeout(temporizador);
    temporizador = undefined;
  };
  inject(DestroyRef).onDestroy(cancelar);
  return {
    escribir(evento: Event): void {
      const texto = (evento.target as HTMLInputElement).value;
      cancelar();
      temporizador = setTimeout(() => {
        temporizador = undefined;
        alAplicar(texto);
      }, ESPERA_BUSQUEDA_MS);
    },
    cancelar,
  };
}
