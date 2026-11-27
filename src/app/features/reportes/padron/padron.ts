import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, SortChangedEvent } from 'ag-grid-community';
import { map } from 'rxjs';
import { FilaReporte, ReportesService } from '../../../core/services/reportes.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  AG_GRID_COLUMNA_BASE,
  AG_GRID_LOCALE,
  simcgGridTheme,
} from '../../../shared/ag-grid/ag-grid-setup';
import { inicialesDe } from '../../../shared/ag-grid/avatar-iniciales';
import { CeldaDosNiveles } from '../../../shared/ag-grid/celda-dos-niveles';
import { ListaTarjetas } from '../../../shared/ag-grid/lista-tarjetas';
import { BarraAcciones } from '../../../shared/barra/barra-acciones';
import { EstadoError, EstadoVacio } from '../../../shared/estado/estado';
import { Icono } from '../../../shared/icono/icono';
import { Paginador } from '../../../shared/paginador/paginador';
import { columnasReporte, ordenDeGrid } from '../reportes-columnas';
import {
  Orden,
  TAMANOS_PAGINA_REPORTE,
  envioFila,
  estatusVisual,
  filtrarFilas,
  nombreFila,
  ordenarFilas,
} from '../reportes-presentacion';

const CONSULTA_MOVIL = '(max-width: 767.98px)';

/**
 * Situación del padrón: todas las declaraciones obligadas (sin intereses) con su estado.
 * El servidor manda todas las filas (~20 mil) y búsqueda, orden y paginación se hacen
 * en el navegador, igual que omisos y preventivos.
 */
@Component({
  selector: 'app-reportes-padron',
  standalone: true,
  imports: [
    AgGridAngular,
    BarraAcciones,
    EstadoError,
    EstadoVacio,
    Icono,
    ListaTarjetas,
    Paginador,
  ],
  templateUrl: './padron.html',
  styleUrl: './padron.scss',
})
export class ReportesPadron {
  private readonly reportes = inject(ReportesService);
  private readonly toast = inject(ToastService);
  private readonly breakpoints = inject(BreakpointObserver);

  protected readonly filas = signal<FilaReporte[]>([]);
  protected readonly cargando = signal(true);
  protected readonly yaCargo = signal(false);
  protected readonly conError = signal(false);
  protected readonly textoBusqueda = signal('');
  // Como el viejo: arranca ordenado por nombre ascendente.
  protected readonly orden = signal<Orden | null>({ clave: 'nombre', direccion: 'asc' });
  protected readonly pagina = signal(0);
  protected readonly limite = signal(TAMANOS_PAGINA_REPORTE[0]);
  protected readonly tamanosPagina = TAMANOS_PAGINA_REPORTE;
  protected readonly esMovil = toSignal(
    this.breakpoints.observe(CONSULTA_MOVIL).pipe(map((r) => r.matches)),
    { initialValue: false },
  );

  protected readonly filtradas = computed(() =>
    ordenarFilas(filtrarFilas(this.filas(), this.textoBusqueda()), this.orden()),
  );
  protected readonly total = computed(() => this.filtradas().length);
  protected readonly filasPagina = computed(() => {
    const inicio = this.pagina() * this.limite();
    return this.filtradas().slice(inicio, inicio + this.limite());
  });

  protected readonly gridTheme = simcgGridTheme;
  protected readonly localeText = AG_GRID_LOCALE;
  protected readonly columnaBase = AG_GRID_COLUMNA_BASE;
  protected readonly obtenerIdFila = (p: { data: FilaReporte }) => String(p.data.id);

  // Tarjetas móviles: las mismas filas que el grid.
  protected readonly idTarjeta = (f: FilaReporte) => f.id;
  protected readonly tituloTarjeta = (f: FilaReporte) => nombreFila(f);
  protected readonly subtituloTarjeta = (f: FilaReporte) => f.curp;
  protected readonly detalleTarjeta = (f: FilaReporte) =>
    [f.dependencia, f.tipoMovimiento, envioFila(f)].filter(Boolean).join(' · ');
  protected readonly estatusTarjeta = estatusVisual;
  protected readonly inicialesTarjeta = (f: FilaReporte) => inicialesDe(f.nombre, f.primerApellido);

  // NOMBRE con avatar de iniciales y ordenado ascendente de inicio, como el viejo.
  protected readonly columnas: ColDef<FilaReporte>[] = columnasReporte(false).map((col) =>
    col.colId === 'nombre'
      ? {
          ...col,
          sort: 'asc' as const,
          valueGetter: undefined,
          cellRenderer: CeldaDosNiveles,
          cellRendererParams: {
            avatar: true,
            principal: (f: FilaReporte) => nombreFila(f),
            iniciales: this.inicialesTarjeta,
          },
        }
      : col,
  );

  constructor() {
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

  protected alOrdenar(evento: SortChangedEvent<FilaReporte>): void {
    this.orden.set(ordenDeGrid(evento));
    this.pagina.set(0);
  }

  protected alEscribir(evento: Event): void {
    this.textoBusqueda.set((evento.target as HTMLInputElement).value);
    this.pagina.set(0);
  }

  protected cambiarLimite(limite: number): void {
    this.limite.set(limite);
    this.pagina.set(0);
  }
}
