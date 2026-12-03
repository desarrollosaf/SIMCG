import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, SortChangedEvent } from 'ag-grid-community';
import { map } from 'rxjs';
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
  TAMANOS_PAGINA_REPORTE,
  detalleTarjetaReporte,
  estatusVisual,
  filtrarFilas,
  nombreFila,
  ordenarFilas,
} from '../../../shared/reportes/reportes-presentacion';
import { CONSULTA_MEDIA, ajustarColumnasMedias } from '../../../shared/ag-grid/columnas-medias';

const CONSULTA_MOVIL = '(max-width: 767.98px)';

/**
 * Situación del padrón: todas las declaraciones obligadas (sin intereses) con su estado.
 * El servidor manda todas las filas (~20 mil) y búsqueda, orden y paginación se hacen
 * en el navegador, igual que omisos y preventivos.
 */
/** Milisegundos que se espera tras la última tecla antes de filtrar. */
const ESPERA_BUSQUEDA_MS = 300;

@Component({
  selector: 'app-reportes-padron',
  standalone: true,
  imports: [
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
  styleUrl: './situacion-padron.scss',
})
export class ReportesSituacionPadron {
  private readonly reportes = inject(ReportesService);
  private readonly toast = inject(ToastService);
  private readonly breakpoints = inject(BreakpointObserver);
  private api: GridApi<FilaReporte> | null = null;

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
  protected readonly esMedio = toSignal(
    this.breakpoints.observe(CONSULTA_MEDIA).pipe(map((r) => r.matches)),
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
  protected readonly detalleTarjeta = (f: FilaReporte) => detalleTarjetaReporte(f, false);
  protected readonly estatusTarjeta = estatusVisual;
  protected readonly inicialesTarjeta = inicialesFila;

  // Ordenado por nombre ascendente de inicio, como el viejo.
  protected readonly columnas: ColDef<FilaReporte>[] = columnasReporte(false, true);

  private temporizadorBusqueda: ReturnType<typeof setTimeout> | undefined;
  private readonly limpiarTemporizador = inject(DestroyRef).onDestroy(() =>
    clearTimeout(this.temporizadorBusqueda),
  );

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
    this.orden.set(ordenDeGrid(evento));
    this.pagina.set(0);
  }

  // Espera a que termine de escribir antes de filtrar (como la lista de servidores públicos).
  protected alEscribir(evento: Event): void {
    const texto = (evento.target as HTMLInputElement).value;
    clearTimeout(this.temporizadorBusqueda);
    this.temporizadorBusqueda = setTimeout(() => {
      this.temporizadorBusqueda = undefined;
      this.textoBusqueda.set(texto);
      this.pagina.set(0);
    }, ESPERA_BUSQUEDA_MS);
  }

  protected cambiarLimite(limite: number): void {
    this.limite.set(limite);
    this.pagina.set(0);
  }
}
