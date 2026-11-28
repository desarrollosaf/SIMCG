import { ColDef, GridApi, SortChangedEvent } from 'ag-grid-community';
import { FilaReporte } from '../../core/services/reportes.service';
import { inicialesDe } from '../../shared/ag-grid/avatar-iniciales';
import { CeldaDosNiveles } from '../../shared/ag-grid/celda-dos-niveles';
import { CeldaEstatus } from '../../shared/ag-grid/celda-estatus';
import { formatearFecha } from '../../shared/utils/fecha';
import {
  ClaveOrden,
  Orden,
  adscripcionCompleta,
  adscripcionSecundaria,
  envioFila,
  estatusVisual,
  nombreFila,
  textoFila,
} from './reportes-presentacion';

// El orden lo hace el componente sobre todas las filas; el grid no debe reordenar la página.
const SIN_ORDEN_LOCAL = () => 0;

const ordenable = (col: ColDef<FilaReporte>): ColDef<FilaReporte> => ({
  ...col,
  sortable: true,
  comparator: SIN_ORDEN_LOCAL,
});

/** Entre 768 y 1100 px se ocultan las columnas secundarias para evitar scroll horizontal. */
export const CONSULTA_MEDIA = '(max-width: 1100px)';

/** Columnas que se ocultan en pantallas medias (el tipo y la fecha del movimiento). */
export const COLUMNAS_SECUNDARIAS = ['fechaDeclaracion'];

/** Muestra u oculta las columnas secundarias según el ancho de la pantalla. */
export function ajustarColumnasMedias(api: GridApi | null | undefined, medio: boolean): void {
  api?.setColumnsVisible(COLUMNAS_SECUNDARIAS, !medio);
}

/** Avatar de iniciales de la fila (nombre + primer apellido). */
export const inicialesFila = (f: FilaReporte): string => inicialesDe(f.nombre, f.primerApellido);

/**
 * Columnas comunes de omisos, preventivos, padrón y comprobante fiscal, con la misma estructura
 * que la lista del Padrón de servidores: Servidor público, Dependencia / cargo, Tipo y fecha de
 * movimiento, Envío y Estado. Preventivos muestra los textos en mayúsculas.
 */
export function columnasReporte(
  mayusculas: boolean,
  nombreAscendente = false,
): ColDef<FilaReporte>[] {
  return [
    ordenable({
      colId: 'nombre',
      headerName: 'Servidor público',
      minWidth: 160,
      flex: 2,
      ...(nombreAscendente ? { sort: 'asc' as const } : {}),
      cellRenderer: CeldaDosNiveles,
      cellRendererParams: {
        avatar: true,
        iniciales: inicialesFila,
        monoSecundario: true,
        principal: (f: FilaReporte) => nombreFila(f, mayusculas),
        secundario: (f: FilaReporte) => textoFila(f.curp, mayusculas),
      },
    }),
    // Las columnas que juntan dos datos no ordenan: los dos datos entrarían en conflicto.
    {
      colId: 'dependencia',
      headerName: 'Dependencia / cargo',
      minWidth: 160,
      flex: 2.2,
      sortable: false,
      cellRenderer: CeldaDosNiveles,
      cellRendererParams: {
        principal: (f: FilaReporte) => textoFila(f.dependencia, mayusculas),
        secundario: (f: FilaReporte) => adscripcionSecundaria(f, mayusculas),
        ayuda: (f: FilaReporte) => adscripcionCompleta(f, mayusculas),
      },
    },
    {
      colId: 'fechaDeclaracion',
      headerName: 'Tipo y fecha de movimiento',
      minWidth: 135,
      flex: 1.2,
      sortable: false,
      cellRenderer: CeldaDosNiveles,
      cellRendererParams: {
        principal: (f: FilaReporte) => f.tipoMovimiento,
        secundario: (f: FilaReporte) => formatearFecha(f.fechaDeclaracion),
      },
    },
    ordenable({
      colId: 'envio',
      headerName: 'Envío',
      minWidth: 110,
      flex: 1.1,
      valueGetter: (p) => (p.data ? envioFila(p.data) : ''),
    }),
    ordenable({
      colId: 'estatus',
      headerName: 'Estado',
      minWidth: 120,
      flex: 1,
      cellRenderer: CeldaEstatus,
      cellRendererParams: { estatus: estatusVisual },
    }),
  ];
}

/** Orden elegido en el encabezado del grid (null = sin orden). */
export function ordenDeGrid<T extends FilaReporte>(evento: SortChangedEvent<T>): Orden | null {
  const columna = evento.api.getColumnState().find((c) => c.sort);
  return columna?.sort ? { clave: columna.colId as ClaveOrden, direccion: columna.sort } : null;
}
