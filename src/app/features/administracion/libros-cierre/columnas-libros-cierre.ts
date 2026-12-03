import { Observable } from 'rxjs';
import { ColDef, SortChangedEvent } from 'ag-grid-community';
import { ColumnaOrdenLibro, DeclaracionLibro } from '../../../core/services/libros-cierre.service';
import { inicialesDe } from '../../../shared/ag-grid/avatar-iniciales';
import { CeldaDosNiveles } from '../../../shared/ag-grid/celda-dos-niveles';
import {
  ENCABEZADO_ADSCRIPCION,
  adscripcionTexto,
  direccionDepartamento,
} from '../../../shared/utils/adscripcion';
import { formatearFecha } from '../../../shared/utils/fecha';
import { CeldaPdf, EstadoPdf } from '../../../shared/ag-grid/celda-pdf';

export const SIN_REGISTRO = 'SIN REGISTRO';

// El orden lo hace el servidor; el grid no debe reordenar la página.
const SIN_ORDEN_LOCAL = () => 0;

export interface OrdenLibro {
  ordenar: ColumnaOrdenLibro;
  sentido: 'asc' | 'desc';
}

const COLUMNA_A_ORDEN: Record<string, ColumnaOrdenLibro> = {
  movimiento: 'movimiento',
  fechaEnvio: 'fecha',
};

export const nombreDeclaracion = (d: DeclaracionLibro): string => d.nombre?.trim() || SIN_REGISTRO;

export const inicialesDeclaracion = (d: DeclaracionLibro): string =>
  d.nombre ? inicialesDe(d.nombre.split(' ')[0], d.nombre.split(' ')[1] ?? '') : '?';

/** Dependencia, dirección y departamento en una sola línea (tarjeta móvil y ayuda de la celda). */
export const adscripcion = (d: DeclaracionLibro): string =>
  adscripcionTexto(d.dependencia, d.direccion, d.departamento);

export function estadoPdfLibro(puedeVer: boolean): EstadoPdf {
  return puedeVer ? 'disponible' : 'sin-permiso';
}

export interface OpcionesColumnasLibros {
  puedeVerPdf: () => boolean;
  pdf: (fila: DeclaracionLibro, privada: boolean) => Observable<Blob>;
}

/** Columnas de la tabla: Servidor público, Cargo, Dependencia / dirección, Movimiento, Envío y PDF. */
export function columnasLibros(opciones: OpcionesColumnasLibros): ColDef<DeclaracionLibro>[] {
  return [
    {
      colId: 'nombre',
      headerName: 'Servidor público',
      minWidth: 180,
      flex: 2,
      sortable: false,
      cellRenderer: CeldaDosNiveles,
      cellRendererParams: {
        avatar: true,
        iniciales: inicialesDeclaracion,
        monoSecundario: true,
        principal: nombreDeclaracion,
        secundario: (d: DeclaracionLibro) => d.curp,
      },
    },
    {
      colId: 'cargo',
      headerName: 'Cargo',
      minWidth: 140,
      flex: 1.4,
      sortable: false,
      field: 'cargo',
    },
    {
      colId: 'dependencia',
      headerName: ENCABEZADO_ADSCRIPCION,
      minWidth: 180,
      flex: 2.2,
      sortable: false,
      cellRenderer: CeldaDosNiveles,
      autoHeight: true,
      cellRendererParams: {
        completo: true,
        principal: (d: DeclaracionLibro) => d.dependencia,
        secundario: (d: DeclaracionLibro) => direccionDepartamento(d.direccion, d.departamento),
        ayuda: adscripcion,
      },
    },
    {
      colId: 'movimiento',
      headerName: 'Movimiento',
      minWidth: 140,
      flex: 1.2,
      sortable: true,
      comparator: SIN_ORDEN_LOCAL,
      field: 'tipoMovimiento',
    },
    {
      colId: 'fechaEnvio',
      headerName: 'Fecha de envío',
      cellClass: 'celda-centrada',
      minWidth: 125,
      flex: 1,
      sortable: true,
      comparator: SIN_ORDEN_LOCAL,
      valueGetter: (p) => formatearFecha(p.data?.fechaEnvio),
    },
    {
      colId: 'pdf',
      headerName: 'Declaración (PDF)',
      cellClass: 'celda-centrada',
      minWidth: 130,
      flex: 0.8,
      sortable: false,
      cellRenderer: CeldaPdf,
      cellRendererParams: {
        estado: () => estadoPdfLibro(opciones.puedeVerPdf()),
        pdf: opciones.pdf,
        soloPublica: true,
      },
    },
  ];
}

/** Orden elegido en el encabezado (null = el predeterminado: fecha de envío descendente). */
export function ordenDeGridLibros(evento: SortChangedEvent<DeclaracionLibro>): OrdenLibro | null {
  const columna = evento.api.getColumnState().find((c) => c.sort);
  const ordenar = columna ? COLUMNA_A_ORDEN[columna.colId] : undefined;
  return columna?.sort && ordenar ? { ordenar, sentido: columna.sort } : null;
}
