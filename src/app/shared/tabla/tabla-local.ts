import { Signal, computed, signal } from '@angular/core';
import { SortChangedEvent } from 'ag-grid-community';
import { TAMANOS_PAGINA, crearBusquedaConEspera } from './tabla';

export interface OrdenTabla<C extends string = string> {
  clave: C;
  direccion: 'asc' | 'desc';
}

/** Orden elegido en el encabezado del grid (null = sin orden). */
export function ordenDeColumna<C extends string>(
  evento: SortChangedEvent<any>, // eslint-disable-line @typescript-eslint/no-explicit-any
): OrdenTabla<C> | null {
  const columna = evento.api.getColumnState().find((c) => c.sort);
  return columna?.sort ? { clave: columna.colId as C, direccion: columna.sort } : null;
}

export interface OpcionesTablaLocal<T, O> {
  filas: Signal<T[]>;
  filtrar: (filas: T[], texto: string) => T[];
  ordenar: (filas: T[], orden: O | null) => T[];
  ordenInicial?: O | null;
  tamanos?: number[];
}

/**
 * Tabla con búsqueda, orden y paginación en el navegador: el servidor manda todas las filas.
 * Se llama al construir el componente (usa inject).
 */
export function crearTablaLocal<T, O>(opciones: OpcionesTablaLocal<T, O>) {
  const tamanosPagina = opciones.tamanos ?? TAMANOS_PAGINA;
  const textoBusqueda = signal('');
  const orden = signal<O | null>(opciones.ordenInicial ?? null);
  const pagina = signal(0);
  const limite = signal(tamanosPagina[0]);

  const filtradas = computed(() =>
    opciones.ordenar(opciones.filtrar(opciones.filas(), textoBusqueda()), orden()),
  );
  const total = computed(() => filtradas().length);
  const filasPagina = computed(() => {
    const inicio = pagina() * limite();
    return filtradas().slice(inicio, inicio + limite());
  });

  const busqueda = crearBusquedaConEspera((texto) => {
    textoBusqueda.set(texto);
    pagina.set(0);
  });

  return {
    textoBusqueda,
    orden,
    pagina,
    limite,
    tamanosPagina,
    filtradas,
    total,
    filasPagina,
    alEscribir: busqueda.escribir,
    cambiarLimite(nuevo: number): void {
      limite.set(nuevo);
      pagina.set(0);
    },
    ordenar(nuevo: O | null): void {
      orden.set(nuevo);
      pagina.set(0);
    },
    /** Al traer filas nuevas: sin búsqueda pendiente, sin texto y en la primera página. */
    reiniciar(): void {
      busqueda.cancelar();
      textoBusqueda.set('');
      pagina.set(0);
    },
  };
}
