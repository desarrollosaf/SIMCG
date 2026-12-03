import { ColDef, SortChangedEvent } from 'ag-grid-community';
import { FilaReporte } from '../../core/services/fila-reporte';
import { inicialesDe } from '../ag-grid/avatar-iniciales';
import { CeldaDosNiveles } from '../ag-grid/celda-dos-niveles';
import { CeldaEstatus } from '../ag-grid/celda-estatus';
import { ENCABEZADO_ADSCRIPCION } from '../utils/adscripcion';
import { formatearFecha } from '../utils/fecha';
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

/** Avatar de iniciales de la fila (nombre + primer apellido). */
export const inicialesFila = (f: FilaReporte): string => inicialesDe(f.nombre, f.primerApellido);

/**
 * Columnas comunes de omisos, preventivos, padrón y comprobante fiscal, con la misma estructura
 * que la lista del Padrón de servidores: Servidor público, Dependencia / dirección, Tipo y fecha de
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
      headerName: ENCABEZADO_ADSCRIPCION,
      minWidth: 160,
      flex: 2.2,
      sortable: false,
      cellRenderer: CeldaDosNiveles,
      autoHeight: true,
      cellRendererParams: {
        completo: true,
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
      cellClass: 'celda-centrada',
      minWidth: 110,
      flex: 1.1,
      valueGetter: (p) => (p.data ? envioFila(p.data) : ''),
    }),
    ordenable({
      colId: 'estatus',
      headerName: 'Estado',
      cellClass: 'celda-centrada',
      minWidth: 150,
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
