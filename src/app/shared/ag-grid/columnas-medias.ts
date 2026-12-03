import { GridApi } from 'ag-grid-community';

/** Entre 768 y 1100 px se ocultan las columnas secundarias para evitar scroll horizontal. */
export const CONSULTA_MEDIA = '(max-width: 1100px)';

/** Columnas que se ocultan en pantallas medias (por defecto, el tipo y la fecha del movimiento). */
export const COLUMNAS_SECUNDARIAS = ['fechaDeclaracion'];

/** Muestra u oculta las columnas secundarias según el ancho de la pantalla. */
export function ajustarColumnasMedias(
  api: GridApi | null | undefined,
  medio: boolean,
  columnas: readonly string[] = COLUMNAS_SECUNDARIAS,
): void {
  api?.setColumnsVisible([...columnas], !medio);
}
