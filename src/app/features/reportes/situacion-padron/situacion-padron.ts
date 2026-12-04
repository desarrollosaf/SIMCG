import { Component, effect, inject, signal } from '@angular/core';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, SortChangedEvent } from 'ag-grid-community';
import { FilaReporte } from '../../../core/services/fila-reporte';
import { ReportesService } from '../../../core/services/reportes.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  AG_GRID_COLUMNA_BASE,
  AG_GRID_LOCALE,
  simcgGridTheme,
} from '../../../shared/ag-grid/ag-grid-setup';
import { ListaTarjetas } from '../../../shared/ag-grid/lista-tarjetas';
import { Ayuda } from '../../../shared/ayuda/ayuda';
import { BarraAcciones } from '../../../shared/barra/barra-acciones';
import { EstadoError, EstadoVacio } from '../../../shared/estado/estado';
import { Icono } from '../../../shared/icono/icono';
import { Paginador } from '../../../shared/paginador/paginador';
import {
  columnasReporte,
  inicialesFila,
  ordenDeGrid,
} from '../../../shared/reportes/reportes-columnas';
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

/**
 * Situación del padrón: todas las declaraciones obligadas (sin intereses) con su estado.
 * El servidor manda todas las filas (~20 mil) y búsqueda, orden y paginación se hacen
 * en el navegador, igual que omisos y preventivos.
 */
@Component({
  selector: 'app-reportes-padron',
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
  templateUrl: './situacion-padron.html',
  styleUrl: '../../../shared/reportes/pagina-tabla.scss',
})
export class ReportesSituacionPadron {
  private readonly reportes = inject(ReportesService);
  private readonly toast = inject(ToastService);
  private api: GridApi<FilaReporte> | null = null;

  protected readonly filas = signal<FilaReporte[]>([]);
  protected readonly cargando = signal(true);
  protected readonly yaCargo = signal(false);
  protected readonly conError = signal(false);
  protected readonly esMovil = esMovil();
  protected readonly esMedio = esMedio();

  // Arranca ordenado por nombre ascendente.
  protected readonly tabla = crearTablaLocal<FilaReporte, Orden>({
    filas: this.filas,
    filtrar: filtrarFilas,
    ordenar: ordenarFilas,
    ordenInicial: { clave: 'nombre', direccion: 'asc' },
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
  protected readonly inicialesTarjeta = inicialesFila;

  // Ordenado por nombre ascendente de inicio, como el viejo.
  protected readonly columnas: ColDef<FilaReporte>[] = columnasReporte(false, true);

  constructor() {
    // Entre 768 y 1100 px se ocultan las columnas secundarias para evitar scroll horizontal.
    effect(() => ajustarColumnasMedias(this.api, this.esMedio()));
    this.cargar();
  }

  protected cargar(): void {
    this.cargando.set(true);
    this.conError.set(false);
    this.reportes.padron().subscribe({
      next: (filas) => {
        this.filas.set(filas);
        this.cargando.set(false);
        this.yaCargo.set(true);
      },
      error: (err: unknown) => {
        this.cargando.set(false);
        this.conError.set(true);
        this.toast.errorHttp(err, 'No se pudo consultar el padrón.');
      },
    });
  }

  protected alIniciarGrid(evento: GridReadyEvent<FilaReporte>): void {
    this.api = evento.api;
    ajustarColumnasMedias(this.api, this.esMedio());
  }

  protected alOrdenar(evento: SortChangedEvent<FilaReporte>): void {
    this.tabla.ordenar(ordenDeGrid(evento));
  }
}
