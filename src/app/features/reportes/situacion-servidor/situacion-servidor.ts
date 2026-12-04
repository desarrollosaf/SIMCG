import { Component, inject, signal } from '@angular/core';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, SortChangedEvent } from 'ag-grid-community';
import { ReportesService, ServidorSituacion } from '../../../core/services/reportes.service';
import { ToastService } from '../../../core/services/toast.service';
import { AccionFila } from '../../../shared/acciones/acciones-celda';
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
  direccionDepartamento,
} from '../../../shared/utils/adscripcion';
import {
  PdfIndividualModal,
  nombreServidor,
} from '../../../shared/reportes/modales/pdf-individual-modal';
import { crearTablaLocal, ordenDeColumna } from '../../../shared/tabla/tabla-local';
import { SIN_ORDEN_LOCAL, esMovil } from '../../../shared/tabla/tabla';
import { filtrarPorPalabras, ordenarPorValor, pajarEnCache } from '../../../shared/utils/texto';
import { TablaSkeleton } from '../../../shared/estado/tabla-skeleton';

const SIN_REGISTRO = 'Sin registro';

export type ClaveOrdenServidor = 'nombre';

export interface OrdenServidor {
  clave: ClaveOrdenServidor;
  direccion: 'asc' | 'desc';
}

const pajarDeServidor = pajarEnCache<ServidorSituacion>((s) =>
  [nombreServidor(s), s.curp, s.dependencia, s.direccion, s.departamento].filter(Boolean).join(' '),
);

/** Búsqueda por palabras en nombre, CURP, dependencia, dirección y departamento (como el buscador del viejo). */
export function filtrarServidores(filas: ServidorSituacion[], texto: string): ServidorSituacion[] {
  return filtrarPorPalabras(filas, texto, pajarDeServidor);
}

export function ordenarServidores(
  filas: ServidorSituacion[],
  orden: OrdenServidor | null,
): ServidorSituacion[] {
  if (!orden) return filas;
  return ordenarPorValor(filas, orden.direccion, nombreServidor);
}

/**
 * Consulta individual por servidor público: lista de servidores y, por cada uno, el PDF con sus
 * declaraciones. La lista llega completa y búsqueda, orden y paginación se hacen en el navegador.
 */
@Component({
  selector: 'app-reportes-situacion-servidor',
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
    PdfIndividualModal,
  ],
  templateUrl: './situacion-servidor.html',
  styleUrl: '../../../shared/reportes/pagina-tabla.scss',
})
export class ReportesSituacionServidor {
  private readonly reportes = inject(ReportesService);
  private readonly toast = inject(ToastService);

  protected readonly filas = signal<ServidorSituacion[]>([]);
  protected readonly cargando = signal(true);
  protected readonly yaCargo = signal(false);
  protected readonly conError = signal(false);
  protected readonly servidorPdf = signal<ServidorSituacion | null>(null);
  protected readonly esMovil = esMovil();

  // Arranca ordenado por nombre ascendente.
  protected readonly tabla = crearTablaLocal<ServidorSituacion, OrdenServidor>({
    filas: this.filas,
    filtrar: filtrarServidores,
    ordenar: ordenarServidores,
    ordenInicial: { clave: 'nombre', direccion: 'asc' },
  });

  protected readonly gridTheme = simcgGridTheme;
  protected readonly localeText = AG_GRID_LOCALE;
  protected readonly columnaBase = AG_GRID_COLUMNA_BASE;
  protected readonly obtenerIdFila = (p: { data: ServidorSituacion }) => String(p.data.id);

  // Tarjetas móviles: las mismas filas que el grid.
  protected readonly idTarjeta = (s: ServidorSituacion) => s.id;
  protected readonly tituloTarjeta = (s: ServidorSituacion) => nombreServidor(s);
  protected readonly subtituloTarjeta = (s: ServidorSituacion) => s.curp;
  protected readonly detalleTarjeta = (s: ServidorSituacion) =>
    [s.dependencia, s.direccion ?? SIN_REGISTRO, s.departamento].filter(Boolean).join(' · ');
  protected readonly inicialesTarjeta = (s: ServidorSituacion) =>
    inicialesDe(s.nombre, s.primerApellido);

  protected readonly acciones: AccionFila<ServidorSituacion>[] = [
    { etiqueta: 'Generar PDF', icono: 'documento', ejecutar: (s) => this.abrirPdf(s) },
  ];

  protected readonly columnas: ColDef<ServidorSituacion>[] = [
    {
      colId: 'nombre',
      headerName: 'Servidor público',
      minWidth: 200,
      flex: 2,
      sortable: true,
      sort: 'asc',
      comparator: SIN_ORDEN_LOCAL,
      cellRenderer: CeldaDosNiveles,
      cellRendererParams: {
        avatar: true,
        iniciales: this.inicialesTarjeta,
        monoSecundario: true,
        principal: (s: ServidorSituacion) => nombreServidor(s),
        secundario: (s: ServidorSituacion) => s.curp,
      },
    },
    {
      colId: 'dependencia',
      headerName: ENCABEZADO_ADSCRIPCION,
      minWidth: 220,
      flex: 2.4,
      cellRenderer: CeldaDosNiveles,
      autoHeight: true,
      cellRendererParams: {
        completo: true,
        principal: (s: ServidorSituacion) => s.dependencia,
        secundario: (s: ServidorSituacion) =>
          direccionDepartamento(s.direccion ?? SIN_REGISTRO, s.departamento),
        ayuda: (s: ServidorSituacion) =>
          adscripcionTexto(s.dependencia, s.direccion, s.departamento),
      },
    },
    {
      colId: 'pdf',
      headerName: 'Situación (PDF)',
      headerClass: 'ag-center-aligned-header',
      cellClass: 'celda-centrada',
      width: 160,
      minWidth: 150,
      cellRenderer: BotonIconoCelda,
      cellRendererParams: {
        etiqueta: 'Generar PDF',
        icono: 'documento',
        ejecutar: (s: ServidorSituacion) => this.abrirPdf(s),
      },
    },
  ];

  constructor() {
    this.cargar();
  }

  protected cargar(): void {
    this.cargando.set(true);
    this.conError.set(false);
    this.reportes.servidoresSituacion().subscribe({
      next: (filas) => {
        this.filas.set(filas);
        this.cargando.set(false);
        this.yaCargo.set(true);
      },
      error: (err: unknown) => {
        this.cargando.set(false);
        this.conError.set(true);
        this.toast.errorHttp(err, 'No se pudo consultar la lista de servidores.');
      },
    });
  }

  protected alOrdenar(evento: SortChangedEvent<ServidorSituacion>): void {
    this.tabla.ordenar(ordenDeColumna<ClaveOrdenServidor>(evento));
  }

  protected abrirPdf(servidor: ServidorSituacion): void {
    this.servidorPdf.set(servidor);
  }
}
