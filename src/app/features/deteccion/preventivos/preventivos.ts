import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, SortChangedEvent } from 'ag-grid-community';
import { catchError, firstValueFrom, map, of } from 'rxjs';
import { FilaReporte } from '../../../core/services/fila-reporte';
import { DeteccionService } from '../../../core/services/deteccion.service';
import { ToastService } from '../../../core/services/toast.service';
import { AccionFila, columnaAcciones } from '../../../shared/acciones/acciones-celda';
import {
  AG_GRID_COLUMNA_BASE,
  AG_GRID_LOCALE,
  simcgGridTheme,
} from '../../../shared/ag-grid/ag-grid-setup';
import { ListaTarjetas } from '../../../shared/ag-grid/lista-tarjetas';
import { Ayuda } from '../../../shared/ayuda/ayuda';
import { BarraAcciones } from '../../../shared/barra/barra-acciones';
import { ConfirmacionService } from '../../../shared/confirmacion/confirmacion.service';
import { EstadoError, EstadoVacio } from '../../../shared/estado/estado';
import { Icono } from '../../../shared/icono/icono';
import { Paginador } from '../../../shared/paginador/paginador';
import { OficioPreventivoModal } from '../../../shared/reportes/modales/oficio-preventivo-modal';
import { ReporteCorreosModal } from '../../../shared/reportes/modales/reporte-correos-modal';
import { columnasReporte, ordenDeGrid } from '../../../shared/reportes/reportes-columnas';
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

/** Declaraciones en tiempo (obligación vigente): oficio preventivo y correo al servidor. */
/** Milisegundos que se espera tras la última tecla antes de filtrar. */
const ESPERA_BUSQUEDA_MS = 300;

@Component({
  selector: 'app-reportes-preventivos',
  standalone: true,
  imports: [
    AgGridAngular,
    Ayuda,
    BarraAcciones,
    EstadoError,
    EstadoVacio,
    Icono,
    ListaTarjetas,
    OficioPreventivoModal,
    Paginador,
    ReporteCorreosModal,
  ],
  templateUrl: './preventivos.html',
  styleUrl: './preventivos.scss',
})
export class ReportesPreventivos {
  private readonly reportes = inject(DeteccionService);
  private readonly toast = inject(ToastService);
  private readonly confirmacion = inject(ConfirmacionService);
  private readonly breakpoints = inject(BreakpointObserver);
  private api: GridApi<FilaReporte> | null = null;

  protected readonly filas = signal<FilaReporte[]>([]);
  protected readonly cargando = signal(true);
  protected readonly yaCargo = signal(false);
  protected readonly conError = signal(false);
  protected readonly textoBusqueda = signal('');
  protected readonly orden = signal<Orden | null>(null);
  protected readonly pagina = signal(0);
  protected readonly limite = signal(TAMANOS_PAGINA_REPORTE[0]);
  protected readonly oficioFila = signal<FilaReporte | null>(null);
  protected readonly modalExcel = signal(false);
  /** Declaraciones con un correo en camino (evita doble envío). */
  protected readonly enviando = signal<ReadonlySet<number>>(new Set());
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
  protected readonly tituloTarjeta = (f: FilaReporte) => nombreFila(f, true);
  protected readonly subtituloTarjeta = (f: FilaReporte) => (f.curp ?? '').toUpperCase();
  protected readonly detalleTarjeta = (f: FilaReporte) => detalleTarjetaReporte(f, true);
  protected readonly estatusTarjeta = estatusVisual;

  protected readonly acciones: AccionFila<FilaReporte>[] = [
    {
      etiqueta: 'Generar oficio',
      icono: 'documento',
      ejecutar: (fila) => this.abrirOficio(fila),
    },
    {
      etiqueta: 'Enviar correo',
      icono: 'sobre',
      visible: (fila) => !this.enviando().has(fila.id),
      ejecutar: (fila) => void this.enviarCorreo(fila),
    },
  ];

  protected readonly columnas: ColDef<FilaReporte>[] = [
    ...columnasReporte(true),
    // Generar oficio y enviar correo van en el menú ⋮, como en el Padrón.
    columnaAcciones(this.acciones),
  ];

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
    this.reportes.preventivos().subscribe({
      next: (filas) => {
        this.filas.set(filas);
        this.cargando.set(false);
        this.yaCargo.set(true);
      },
      error: (err: unknown) => {
        this.cargando.set(false);
        this.conError.set(true);
        this.toast.errorHttp(err, 'No se pudo consultar el reporte.');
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

  protected abrirOficio(fila: FilaReporte): void {
    this.oficioFila.set(fila);
  }

  /** Pide confirmación y envía el correo preventivo; muestra el éxito o el error del servidor. */
  protected async enviarCorreo(fila: FilaReporte): Promise<void> {
    if (this.enviando().has(fila.id)) return;
    const modo = await firstValueFrom(this.reportes.modoEnvios().pipe(catchError(() => of(null))));
    const aviso = !modo
      ? ''
      : modo.habilitados
        ? ''
        : modo.capturados
          ? ' Modo desarrollo: no le llegará; quedará en el buzón de pruebas (Mailpit).'
          : ' Modo desarrollo: no se enviará; solo se registra en el log.';
    const confirmado = await this.confirmacion.confirmar({
      titulo: modo && !modo.habilitados ? 'Enviar correo (modo desarrollo)' : 'Enviar correo',
      mensaje: `¿Enviar el correo preventivo a ${nombreFila(fila, true)}?${aviso}`,
      textoConfirmar: 'Enviar',
    });
    if (!confirmado) return;

    this.marcarEnvio(fila.id, true);
    this.reportes.enviarCorreoPreventivo(fila.id).subscribe({
      next: (r) => {
        this.marcarEnvio(fila.id, false);
        if (r?.capturado)
          this.toast.info('Modo desarrollo: el correo quedó en el buzón de pruebas (Mailpit).');
        else if (r?.simulado) this.toast.info('Modo desarrollo: no se envió el correo.');
        else this.toast.success('Correo enviado con éxito.');
      },
      error: (err: unknown) => {
        this.marcarEnvio(fila.id, false);
        this.toast.errorHttp(err, 'No se pudo enviar el correo.');
      },
    });
  }

  private marcarEnvio(id: number, enCurso: boolean): void {
    const siguiente = new Set(this.enviando());
    if (enCurso) siguiente.add(id);
    else siguiente.delete(id);
    this.enviando.set(siguiente);
  }
}
