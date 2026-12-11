import { Component, effect, inject, signal } from '@angular/core';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, SortChangedEvent } from 'ag-grid-community';
import { FilaReporte } from '../../../core/services/fila-reporte';
import { DeteccionService } from '../../../core/services/deteccion.service';
import { ToastService } from '../../../core/services/toast.service';
import { AccionFila } from '../../../shared/acciones/acciones-celda';
import {
  AG_GRID_COLUMNA_BASE,
  AG_GRID_LOCALE,
  simcgGridTheme,
} from '../../../shared/ag-grid/ag-grid-setup';
import { BotonIconoCelda } from '../../../shared/ag-grid/boton-icono-celda';
import { ListaTarjetas } from '../../../shared/ag-grid/lista-tarjetas';
import { Ayuda } from '../../../shared/ayuda/ayuda';
import { BarraAcciones } from '../../../shared/barra/barra-acciones';
import { EstadoError, EstadoVacio } from '../../../shared/estado/estado';
import { Icono } from '../../../shared/icono/icono';
import { Paginador } from '../../../shared/paginador/paginador';
import { RangoFechas } from '../../../shared/rango-fechas/rango-fechas';
import { descargarBlob, nombreDeContentDisposition } from '../../../shared/utils/descarga';
import { OficioOmisoModal } from '../../../shared/reportes/modales/oficio-omiso-modal';
import { columnasReporte, ordenDeGrid } from '../../../shared/reportes/reportes-columnas';
import {
  Orden,
  detalleTarjetaReporte,
  estatusVisual,
  filtrarFilas,
  nombreFila,
  ordenarFilas,
} from '../../../shared/reportes/reportes-presentacion';
import { ajustarColumnasMedias } from '../../../shared/ag-grid/columnas-medias';
import { crearTablaLocal } from '../../../shared/tabla/tabla-local';
import { esMedio, esMovil } from '../../../shared/tabla/tabla';
import { TablaSkeleton } from '../../../shared/estado/tabla-skeleton';

/** Detección de omisos y envíos extemporáneos por rango de fechas, con oficio de remisión. */
@Component({
  selector: 'app-reportes-omisos',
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
    OficioOmisoModal,
    Paginador,
    RangoFechas,
  ],
  templateUrl: './omisos.html',
  styleUrl: './omisos.scss',
})
export class ReportesOmisos {
  private readonly reportes = inject(DeteccionService);
  private readonly toast = inject(ToastService);
  private api: GridApi<FilaReporte> | null = null;

  protected readonly fechaInicio = signal('');
  protected readonly fechaFin = signal('');
  protected readonly filas = signal<FilaReporte[]>([]);
  protected readonly cargando = signal(false);
  protected readonly exportando = signal(false);
  protected readonly yaBusco = signal(false);
  protected readonly conError = signal(false);
  protected readonly oficioFila = signal<FilaReporte | null>(null);
  protected readonly esMovil = esMovil();
  protected readonly esMedio = esMedio();

  protected readonly tabla = crearTablaLocal<FilaReporte, Orden>({
    filas: this.filas,
    filtrar: filtrarFilas,
    ordenar: ordenarFilas,
    ordenInicial: null,
  });

  protected readonly gridTheme = simcgGridTheme;
  protected readonly localeText = AG_GRID_LOCALE;
  protected readonly columnaBase = AG_GRID_COLUMNA_BASE;
  protected readonly obtenerIdFila = (p: { data: FilaReporte }) => String(p.data.id);

  // Tarjetas móviles: las mismas filas que el grid.
  protected readonly idTarjeta = (f: FilaReporte) => f.id;
  protected readonly tituloTarjeta = (f: FilaReporte) => nombreFila(f);
  protected readonly subtituloTarjeta = (f: FilaReporte) => f.curp;
  protected readonly detalleTarjeta = (f: FilaReporte) => detalleTarjetaReporte(f, false);
  protected readonly estatusTarjeta = estatusVisual;

  protected readonly acciones: AccionFila<FilaReporte>[] = [
    {
      etiqueta: 'Generar oficio',
      icono: 'documento',
      ejecutar: (fila) => this.abrirOficio(fila),
    },
  ];

  protected readonly columnas: ColDef<FilaReporte>[] = [
    ...columnasReporte(false),
    {
      colId: 'oficio',
      headerName: 'Oficio de remisión',
      cellClass: 'celda-centrada',
      width: 150,
      minWidth: 130,
      sortable: false,
      cellRenderer: BotonIconoCelda,
      cellRendererParams: {
        etiqueta: 'Generar oficio',
        icono: 'documento',
        ejecutar: (fila: FilaReporte) => this.abrirOficio(fila),
      },
    },
  ];

  constructor() {
    // Entre 768 y 1100 px se ocultan las columnas secundarias para evitar scroll horizontal.
    effect(() => ajustarColumnasMedias(this.api, this.esMedio()));
  }

  protected alIniciarGrid(evento: GridReadyEvent<FilaReporte>): void {
    this.api = evento.api;
    ajustarColumnasMedias(this.api, this.esMedio());
  }

  protected alOrdenar(evento: SortChangedEvent<FilaReporte>): void {
    this.tabla.ordenar(ordenDeGrid(evento));
  }

  protected buscar(): void {
    if (!this.fechasCompletas()) return;
    this.cargando.set(true);
    this.conError.set(false);
    this.reportes.omisos(this.fechaInicio(), this.fechaFin()).subscribe({
      next: (filas) => {
        this.filas.set(filas);
        this.tabla.reiniciar();
        this.cargando.set(false);
        this.yaBusco.set(true);
      },
      error: (err: unknown) => {
        this.cargando.set(false);
        this.conError.set(true);
        this.toast.errorHttp(err, 'No se pudo consultar el reporte.');
      },
    });
  }

  protected exportar(): void {
    if (!this.fechasCompletas() || this.exportando()) return;
    this.exportando.set(true);
    this.reportes.excelCorreos('REMISION', this.fechaInicio(), this.fechaFin()).subscribe({
      next: (respuesta) => {
        this.exportando.set(false);
        if (respuesta.body) {
          descargarBlob(respuesta.body, nombreDeContentDisposition(respuesta) ?? 'oficios-omisos.xlsx');
        }
      },
      error: (err: unknown) => {
        this.exportando.set(false);
        this.toast.errorHttp(err, 'No se pudo exportar el reporte.');
      },
    });
  }

  protected abrirOficio(fila: FilaReporte): void {
    this.oficioFila.set(fila);
  }

  private fechasCompletas(): boolean {
    if (this.fechaInicio() && this.fechaFin()) return true;
    this.toast.error('Favor de llenar los campos de fecha');
    return false;
  }
}
