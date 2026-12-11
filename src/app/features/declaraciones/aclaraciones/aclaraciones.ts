import { Component, inject, signal } from '@angular/core';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, SortChangedEvent } from 'ag-grid-community';
import { FilaAclaracion, DeclaracionesService } from '../../../core/services/declaraciones.service';
import { ServidoresService } from '../../../core/services/servidores.service';
import { ToastService } from '../../../core/services/toast.service';
import { AccionFila } from '../../../shared/acciones/menu-acciones';
import {
  AG_GRID_COLUMNA_BASE,
  AG_GRID_LOCALE,
  simcgGridTheme,
} from '../../../shared/ag-grid/ag-grid-setup';
import { inicialesDe } from '../../../shared/ag-grid/avatar-iniciales';
import { BotonIconoCelda } from '../../../shared/ag-grid/boton-icono-celda';
import { CeldaDosNiveles } from '../../../shared/ag-grid/celda-dos-niveles';
import { ListaTarjetas } from '../../../shared/ag-grid/lista-tarjetas';
import { Ayuda } from '../../../shared/ayuda/ayuda';
import { BarraAcciones } from '../../../shared/barra/barra-acciones';
import { EstadoError, EstadoVacio } from '../../../shared/estado/estado';
import { Icono } from '../../../shared/icono/icono';
import { Paginador } from '../../../shared/paginador/paginador';
import {
  ENCABEZADO_ADSCRIPCION,
  adscripcionTexto,
  subAdscripcion,
} from '../../../shared/utils/adscripcion';
import { abrirPdf } from '../../../shared/utils/descarga';
import { crearTablaLocal, ordenDeColumna } from '../../../shared/tabla/tabla-local';
import { SIN_ORDEN_LOCAL, esMovil } from '../../../shared/tabla/tabla';
import { filtrarPorPalabras, ordenarPorValor, pajarNormalizado } from '../../../shared/utils/texto';
import { TablaSkeleton } from '../../../shared/estado/tabla-skeleton';

export const SIN_REGISTRO = 'SIN REGISTRO';

export type ClaveOrdenAclaracion = 'nombre' | 'tipoMovimiento';

export interface OrdenAclaracion {
  clave: ClaveOrdenAclaracion;
  direccion: 'asc' | 'desc';
}

const mayusculas = (valor: string | null | undefined): string => (valor ?? '').toUpperCase();

/** Nombre completo en mayúsculas, como el sistema anterior. */
export function nombreAclaracion(f: FilaAclaracion): string {
  return [f.nombre, f.primerApellido, f.segundoApellido]
    .filter((p): p is string => !!p && p.trim() !== '')
    .join(' ')
    .toUpperCase();
}

/** Dirección en mayúsculas o «SIN REGISTRO» si el servidor no tiene. */
export function direccionAclaracion(f: FilaAclaracion): string {
  return f.direccion ? f.direccion.toUpperCase() : SIN_REGISTRO;
}

/** Debajo de la dependencia: «Dirección · Departamento» y, en otra línea, el cargo. */
export function adscripcionAclaracion(f: FilaAclaracion): string {
  return subAdscripcion(direccionAclaracion(f), mayusculas(f.departamento), mayusculas(f.cargo));
}

function valorOrden(f: FilaAclaracion, clave: ClaveOrdenAclaracion): string {
  switch (clave) {
    case 'nombre':
      return nombreAclaracion(f);
    case 'tipoMovimiento':
      return mayusculas(f.tipoMovimiento);
  }
}

/** Búsqueda en el navegador sobre las columnas visibles (como el buscador de DataTables). */
export function filtrarAclaraciones(filas: FilaAclaracion[], texto: string): FilaAclaracion[] {
  return filtrarPorPalabras(
    filas,
    texto,
    pajarNormalizado((f: FilaAclaracion) =>
      [
        nombreAclaracion(f),
        mayusculas(f.cargo),
        mayusculas(f.curp),
        mayusculas(f.dependencia),
        direccionAclaracion(f),
        mayusculas(f.departamento),
        mayusculas(f.tipoMovimiento),
      ].join(' '),
    ),
  );
}

export function ordenarAclaraciones(
  filas: FilaAclaracion[],
  orden: OrdenAclaracion | null,
): FilaAclaracion[] {
  if (!orden) return filas;
  return ordenarPorValor(filas, orden.direccion, (f) => valorOrden(f, orden.clave));
}

const ordenable = (col: ColDef<FilaAclaracion>): ColDef<FilaAclaracion> => ({
  ...col,
  sortable: true,
  comparator: SIN_ORDEN_LOCAL,
});

/**
 * Consulta de Aclaraciones: declaraciones con aclaración enviada por el servidor público.
 * El servidor manda todas las filas y búsqueda, orden y paginación se hacen en el navegador.
 */
@Component({
  selector: 'app-reportes-aclaraciones',
  standalone: true,
  imports: [
    TablaSkeleton,
    AgGridAngular,
    Ayuda,
    BarraAcciones,
    EstadoError,
    EstadoVacio,
    Icono,
    ListaTarjetas,
    Paginador,
  ],
  templateUrl: './aclaraciones.html',
  styleUrl: '../../../shared/reportes/pagina-tabla.scss',
})
export class ReportesAclaraciones {
  private readonly reportes = inject(DeclaracionesService);
  private readonly servidores = inject(ServidoresService);
  private readonly toast = inject(ToastService);
  private api: GridApi<FilaAclaracion> | null = null;

  protected readonly filas = signal<FilaAclaracion[]>([]);
  protected readonly cargando = signal(true);
  protected readonly yaCargo = signal(false);
  protected readonly conError = signal(false);
  /** Declaración cuyo PDF se está generando (tarda unos segundos). */
  protected readonly generando = signal<number | null>(null);
  protected readonly esMovil = esMovil();

  // Arranca ordenado por nombre ascendente.
  protected readonly tabla = crearTablaLocal<FilaAclaracion, OrdenAclaracion>({
    filas: this.filas,
    filtrar: filtrarAclaraciones,
    ordenar: ordenarAclaraciones,
    ordenInicial: { clave: 'nombre', direccion: 'asc' },
  });

  protected readonly gridTheme = simcgGridTheme;
  protected readonly localeText = AG_GRID_LOCALE;
  protected readonly columnaBase = AG_GRID_COLUMNA_BASE;
  protected readonly obtenerIdFila = (p: { data: FilaAclaracion }) => String(p.data.id);

  // Tarjetas móviles: las mismas filas que el grid.
  protected readonly idTarjeta = (f: FilaAclaracion) => f.id;
  protected readonly tituloTarjeta = nombreAclaracion;
  protected readonly subtituloTarjeta = (f: FilaAclaracion) => mayusculas(f.curp);
  protected readonly detalleTarjeta = (f: FilaAclaracion) =>
    [
      mayusculas(f.dependencia),
      direccionAclaracion(f),
      mayusculas(f.departamento),
      mayusculas(f.tipoMovimiento),
    ]
      .filter(Boolean)
      .join(' · ');
  protected readonly inicialesTarjeta = (f: FilaAclaracion) =>
    inicialesDe(f.nombre, f.primerApellido);
  protected readonly accionesTarjeta: AccionFila<FilaAclaracion>[] = [
    { etiqueta: 'Ver PDF', icono: 'documento', ejecutar: (f) => this.verPdf(f) },
  ];

  protected readonly columnas: ColDef<FilaAclaracion>[] = [
    ordenable({
      colId: 'nombre',
      headerName: 'Servidor público',
      minWidth: 200,
      flex: 2,
      sort: 'asc',
      cellRenderer: CeldaDosNiveles,
      cellRendererParams: {
        avatar: true,
        iniciales: this.inicialesTarjeta,
        monoSecundario: true,
        principal: nombreAclaracion,
        secundario: (f: FilaAclaracion) => mayusculas(f.curp),
      },
    }),
    {
      colId: 'dependencia',
      headerName: ENCABEZADO_ADSCRIPCION,
      minWidth: 200,
      flex: 2.4,
      sortable: false,
      cellRenderer: CeldaDosNiveles,
      autoHeight: true,
      cellRendererParams: {
        completo: true,
        principal: (f: FilaAclaracion) => mayusculas(f.dependencia),
        secundario: adscripcionAclaracion,
        ayuda: (f: FilaAclaracion) =>
          adscripcionTexto(
            mayusculas(f.dependencia),
            direccionAclaracion(f),
            mayusculas(f.departamento),
          ),
      },
    },
    ordenable({
      colId: 'tipoMovimiento',
      headerName: 'Tipo de movimiento',
      minWidth: 150,
      flex: 1.1,
      valueGetter: (p) => mayusculas(p.data?.tipoMovimiento),
    }),
    {
      colId: 'pdf',
      headerName: 'Aclaración (PDF)',
      headerClass: 'ag-center-aligned-header',
      cellClass: 'celda-centrada',
      width: 160,
      minWidth: 150,
      sortable: false,
      cellRenderer: BotonIconoCelda,
      cellRendererParams: {
        etiqueta: 'Ver PDF',
        icono: 'documento',
        ejecutar: (f: FilaAclaracion) => this.verPdf(f),
        deshabilitado: (f: FilaAclaracion) => this.generando() === f.id,
      },
    },
  ];

  constructor() {
    this.cargar();
  }

  protected cargar(): void {
    this.cargando.set(true);
    this.conError.set(false);
    this.reportes.aclaraciones().subscribe({
      next: (filas) => {
        this.filas.set(filas);
        this.cargando.set(false);
        this.yaCargo.set(true);
      },
      error: (err: unknown) => {
        this.cargando.set(false);
        this.conError.set(true);
        this.toast.errorHttp(err, 'No se pudieron consultar las aclaraciones.');
      },
    });
  }

  /** Declaración pública del servidor, en una pestaña nueva (como en Movimientos). */
  protected verPdf(fila: FilaAclaracion): void {
    if (this.generando() !== null) return;
    this.generando.set(fila.id);
    this.api?.refreshCells({ force: true });
    this.servidores.pdfDeclaracion(fila.servidorId, fila.id, false).subscribe({
      next: (blob) => {
        this.terminarPdf();
        abrirPdf(blob, `declaracion-publica-${fila.id}.pdf`);
      },
      error: (err: unknown) => {
        this.terminarPdf();
        this.toast.errorHttp(err, 'No se pudo generar el PDF de la declaración.');
      },
    });
  }

  private terminarPdf(): void {
    this.generando.set(null);
    this.api?.refreshCells({ force: true });
  }

  protected alIniciarGrid(evento: GridReadyEvent<FilaAclaracion>): void {
    this.api = evento.api;
  }

  protected alOrdenar(evento: SortChangedEvent<FilaAclaracion>): void {
    this.tabla.ordenar(ordenDeColumna<ClaveOrdenAclaracion>(evento));
  }
}
