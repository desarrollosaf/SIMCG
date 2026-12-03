import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, OnDestroy, computed, effect, signal, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { AgGridAngular } from 'ag-grid-angular';
import {
  ColDef,
  GetRowIdParams,
  GridApi,
  GridReadyEvent,
  SortChangedEvent,
} from 'ag-grid-community';
import { map } from 'rxjs';
import {
  ActaCierre,
  ArchivoActa,
  DeclaracionLibro,
  LibrosCierreService,
  ResumenLibros,
  TipoLibro,
} from '../../../core/services/libros-cierre.service';
import { ConfirmacionService } from '../../../shared/confirmacion/confirmacion.service';
import { ToastService } from '../../../core/services/toast.service';
import { AuthService } from '../../../core/services/auth.service';
import { ServidoresService } from '../../../core/services/servidores.service';
import {
  AG_GRID_COLUMNA_BASE,
  AG_GRID_LOCALE,
  simcgGridTheme,
} from '../../../shared/ag-grid/ag-grid-setup';
import { ListaTarjetas } from '../../../shared/ag-grid/lista-tarjetas';
import { AccionFila } from '../../../shared/acciones/menu-acciones';
import { BarraAcciones } from '../../../shared/barra/barra-acciones';
import { EstadoError, EstadoVacio } from '../../../shared/estado/estado';
import { Ayuda } from '../../../shared/ayuda/ayuda';
import { Icono } from '../../../shared/icono/icono';
import { Modal } from '../../../shared/modal/modal';
import { Paginador } from '../../../shared/paginador/paginador';
import { puedeVerPdf } from '../../../core/access/acceso-por-rol';
import {
  OrdenLibro,
  adscripcion,
  columnasLibros,
  inicialesDeclaracion,
  nombreDeclaracion,
  ordenDeGridLibros,
} from './columnas-libros-cierre';
import { CONSULTA_MEDIA, ajustarColumnasMedias } from '../../../shared/ag-grid/columnas-medias';
import { CeldaActa, CeldaSoporte, CeldaSubidaActa, FilaActa } from './celdas-actas';
import {
  abrirPdf,
  descargarBlob,
  formatearFecha,
  mensajeDeError,
  nombreDeContentDisposition,
} from '../../../shared/utils/descarga';

/** Entre 768 y 1100 px se oculta el cargo para evitar scroll horizontal. */
const COLUMNAS_LIBROS_SECUNDARIAS = ['cargo'];

const ESPERA_BUSQUEDA_MS = 350;
const TAMANOS_PAGINA = [10, 20, 50, 100];
const CONSULTA_MOVIL = '(max-width: 767.98px)';
const MAX_ACTA_BYTES = 15 * 1024 * 1024;

export interface PestanaLibro {
  clave: TipoLibro;
  etiqueta: string;
}

export const PESTANAS: readonly PestanaLibro[] = [
  { clave: 'inicial', etiqueta: 'Inicial' },
  { clave: 'modificacion', etiqueta: 'Modificación' },
  { clave: 'conclusion', etiqueta: 'Conclusión' },
];

@Component({
  selector: 'app-libros-cierre',
  standalone: true,
  imports: [
    AgGridAngular,
    Ayuda,
    BarraAcciones,
    EstadoError,
    EstadoVacio,
    Icono,
    ListaTarjetas,
    Modal,
    Paginador,
  ],
  templateUrl: './libros-cierre.html',
  styleUrl: './libros-cierre.scss',
})
export class LibrosCierre implements OnDestroy {
  private readonly librosCierreService = inject(LibrosCierreService);
  private readonly toastService = inject(ToastService);
  private readonly confirmacion = inject(ConfirmacionService);
  private readonly authService = inject(AuthService);
  private readonly servidoresService = inject(ServidoresService);
  private readonly breakpoints = inject(BreakpointObserver);
  private api: GridApi<DeclaracionLibro> | null = null;

  protected readonly pestanas = PESTANAS;
  protected readonly tamanosPagina = TAMANOS_PAGINA;
  protected readonly extensionesActa = ['.pdf', '.tif', '.tiff'];
  protected readonly maxBytesActa = MAX_ACTA_BYTES;

  /** Como el viejo: la página siempre muestra el año calendario en curso. */
  protected readonly anio = signal(new Date().getFullYear());
  /** Años que se pueden elegir dentro del modal de actas de cierre. */
  protected readonly anios = signal<number[]>([this.anio()]);
  protected readonly anioActas = signal(this.anio());
  protected readonly tipo = signal<TipoLibro>('inicial');
  protected readonly resumen = signal<ResumenLibros | null>(null);
  protected readonly filas = signal<DeclaracionLibro[]>([]);
  protected readonly total = signal(0);
  protected readonly cargando = signal(true);
  protected readonly yaCargo = signal(false);
  protected readonly conError = signal(false);
  protected readonly orden = signal<OrdenLibro | null>(null);
  protected readonly esMovil = toSignal(
    this.breakpoints.observe(CONSULTA_MOVIL).pipe(map((r) => r.matches)),
    { initialValue: false },
  );
  protected readonly esMedio = toSignal(
    this.breakpoints.observe(CONSULTA_MEDIA).pipe(map((r) => r.matches)),
    { initialValue: false },
  );
  protected readonly pagina = signal(0);
  protected readonly limite = signal(TAMANOS_PAGINA[0]);
  protected readonly buscar = signal('');

  protected readonly panelAbierto = signal(false);
  protected readonly actas = signal<ActaCierre[]>([]);
  protected readonly cargandoActas = signal(false);
  protected readonly guardando = signal<TipoLibro | null>(null);
  protected readonly archivosActa = signal<Partial<Record<TipoLibro, File | null>>>({});

  protected readonly sinDeclaraciones = computed(() => {
    const r = this.resumen();
    return r !== null && r.inicial.total + r.modificacion.total + r.conclusion.total === 0;
  });
  protected readonly resumenActual = computed(() => this.resumen()?.[this.tipo()] ?? null);

  protected readonly gridTheme = simcgGridTheme;
  protected readonly localeText = AG_GRID_LOCALE;
  protected readonly columnaBase = AG_GRID_COLUMNA_BASE;
  protected readonly obtenerIdFila = (p: GetRowIdParams<DeclaracionLibro>): string =>
    String(p.data.id);
  protected readonly puedeVerPdf = computed(() =>
    puedeVerPdf(this.authService.currentUser()?.roles),
  );
  protected readonly columnas: ColDef<DeclaracionLibro>[] = columnasLibros({
    puedeVerPdf: () => this.puedeVerPdf(),
    pdf: (fila, privada) => this.pdfDeclaracion(fila, privada),
  });

  // Tarjetas móviles: las mismas filas que el grid.
  protected readonly idTarjeta = (f: DeclaracionLibro) => f.id;
  protected readonly tituloTarjeta = nombreDeclaracion;
  protected readonly inicialesTarjeta = inicialesDeclaracion;
  protected readonly subtituloTarjeta = (f: DeclaracionLibro) => f.curp;
  protected readonly detalleTarjeta = (f: DeclaracionLibro) =>
    [adscripcion(f), f.tipoMovimiento, formatearFecha(f.fechaEnvio)].filter(Boolean).join(' · ');
  protected readonly accionesTarjeta: AccionFila<DeclaracionLibro>[] = [
    {
      etiqueta: 'Declaración pública (PDF)',
      icono: 'documento',
      visible: () => this.puedeVerPdf(),
      ejecutar: (f) => this.abrirPdfDeclaracion(f, false),
    },
  ];

  protected readonly filasActas = computed<FilaActa[]>(() =>
    this.actas().map((a) => ({
      ...a,
      etiqueta: this.etiquetaTipo(a.tipo),
      archivo: this.archivosActa()[a.tipo] ?? null,
      guardandoEsta: this.guardando() === a.tipo,
      bloqueado: this.guardando() !== null,
    })),
  );
  protected readonly columnaBaseActas: ColDef<FilaActa> = {
    sortable: false,
    wrapText: true,
    autoHeight: true,
  };
  protected readonly obtenerIdActa = (p: GetRowIdParams<FilaActa>): string => p.data.tipo;
  protected readonly columnasActas: ColDef<FilaActa>[] = [
    { field: 'etiqueta', headerName: 'Movimiento', minWidth: 140, flex: 1 },
    {
      colId: 'acta',
      headerName: 'Acta',
      cellClass: 'celda-centrada',
      minWidth: 180,
      flex: 1.3,
      cellRenderer: CeldaActa,
      cellRendererParams: {
        descargar: (acta: ActaCierre, archivo: ArchivoActa) => this.descargar(acta, archivo),
      },
    },
    {
      colId: 'soporte',
      headerName: 'Soporte',
      cellClass: 'celda-centrada',
      minWidth: 160,
      flex: 1,
      cellRenderer: CeldaSoporte,
      cellRendererParams: {
        descargar: (acta: ActaCierre, archivo: ArchivoActa) => this.descargar(acta, archivo),
      },
    },
    {
      field: 'actualizado',
      headerName: 'Última actualización',
      minWidth: 160,
      flex: 1,
      valueFormatter: (p) => (p.value ? formatearFecha(p.value as string) : '—'),
    },
    {
      colId: 'nueva',
      headerName: 'Nueva acta (PDF o TIFF)',
      cellClass: 'celda-centrada',
      minWidth: 280,
      flex: 1.6,
      cellRenderer: CeldaSubidaActa,
      cellRendererParams: {
        extensiones: this.extensionesActa,
        maxBytes: this.maxBytesActa,
        elegirArchivo: (tipo: TipoLibro, archivo: File | null) =>
          this.elegirArchivoActa(tipo, archivo),
        guardar: (acta: ActaCierre) => this.guardarActa(acta),
      },
    },
  ];

  private temporizador: ReturnType<typeof setTimeout> | undefined;
  private peticion = 0;

  constructor() {
    // Entre 768 y 1100 px se oculta la columna secundaria para evitar scroll horizontal.
    effect(() => ajustarColumnasMedias(this.api, this.esMedio(), COLUMNAS_LIBROS_SECUNDARIAS));
    this.cargarAnios();
    this.cargarResumen();
    this.cargarDeclaraciones();
  }

  ngOnDestroy(): void {
    clearTimeout(this.temporizador);
  }

  /** Cambia el año dentro del modal de actas y recarga las actas de ese año. */
  cambiarAnioActas(evento: Event): void {
    this.anioActas.set(Number((evento.target as HTMLSelectElement).value));
    this.archivosActa.set({});
    this.cargarActas();
  }

  seleccionarTipo(tipo: TipoLibro): void {
    if (tipo === this.tipo()) return;
    this.tipo.set(tipo);
    this.pagina.set(0);
    this.cargarDeclaraciones();
  }

  /** Navegación con flechas entre pestañas (patrón WAI-ARIA tabs). */
  alTeclaPestana(evento: KeyboardEvent, indice: number): void {
    const ultimo = PESTANAS.length - 1;
    let destino: number;
    switch (evento.key) {
      case 'ArrowRight':
        destino = indice === ultimo ? 0 : indice + 1;
        break;
      case 'ArrowLeft':
        destino = indice === 0 ? ultimo : indice - 1;
        break;
      case 'Home':
        destino = 0;
        break;
      case 'End':
        destino = ultimo;
        break;
      default:
        return;
    }
    evento.preventDefault();
    this.seleccionarTipo(PESTANAS[destino].clave);
    const pestanas = (
      evento.currentTarget as HTMLElement
    ).parentElement?.querySelectorAll<HTMLElement>('[role="tab"]');
    pestanas?.[destino]?.focus();
  }

  alEscribir(evento: Event): void {
    this.buscar.set((evento.target as HTMLInputElement).value);
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => {
      this.pagina.set(0);
      this.cargarDeclaraciones();
    }, ESPERA_BUSQUEDA_MS);
  }

  cambiarLimite(limite: number): void {
    this.limite.set(limite);
    this.pagina.set(0);
    this.cargarDeclaraciones();
  }

  irAPagina(pagina: number): void {
    this.pagina.set(pagina);
    this.cargarDeclaraciones();
  }

  alIniciarGrid(evento: GridReadyEvent<DeclaracionLibro>): void {
    this.api = evento.api;
    ajustarColumnasMedias(this.api, this.esMedio(), COLUMNAS_LIBROS_SECUNDARIAS);
  }

  alOrdenar(evento: SortChangedEvent<DeclaracionLibro>): void {
    this.orden.set(ordenDeGridLibros(evento));
    this.pagina.set(0);
    this.cargarDeclaraciones();
  }

  reintentar(): void {
    this.cargarDeclaraciones();
  }

  private pdfDeclaracion(fila: DeclaracionLibro, privada: boolean) {
    return this.servidoresService.pdfDeclaracion(fila.servidorId, fila.id, privada);
  }

  private abrirPdfDeclaracion(fila: DeclaracionLibro, privada: boolean): void {
    this.pdfDeclaracion(fila, privada).subscribe({
      next: (blob) => abrirPdf(blob),
      error: (err: unknown) =>
        this.toastService.errorHttp(err, 'No se pudo generar el PDF de la declaración.'),
    });
  }

  // ---- Actas de cierre ----

  abrirPanel(): void {
    this.panelAbierto.set(true);
    this.anioActas.set(this.anio());
    this.archivosActa.set({});
    this.cargarActas();
  }

  cerrarPanel(): void {
    this.panelAbierto.set(false);
  }

  elegirArchivoActa(tipo: TipoLibro, archivo: File | null): void {
    this.archivosActa.update((actual) => ({ ...actual, [tipo]: archivo }));
  }

  descargar(acta: ActaCierre, archivo: ArchivoActa): void {
    if (acta.id === null) return;
    this.librosCierreService.descargarArchivo(acta.id, archivo).subscribe({
      next: (respuesta) => {
        if (!respuesta.body) return;
        const alterno = archivo === 'acta' ? (acta.nombreActa ?? 'acta.pdf') : 'soporte.xlsx';
        descargarBlob(respuesta.body, nombreDeContentDisposition(respuesta) ?? alterno);
      },
      error: () => this.toastService.error('No se pudo descargar el archivo.'),
    });
  }

  async guardarActa(acta: ActaCierre): Promise<void> {
    const archivo = this.archivosActa()[acta.tipo];
    const anio = this.anioActas();
    if (!archivo || this.guardando()) return;

    if (acta.tieneActa) {
      const confirmado = await this.confirmacion.confirmar({
        tipo: 'advertencia',
        titulo: '¿Reemplazar el acta existente?',
        mensaje: `Ya hay un acta de ${this.etiquetaTipo(acta.tipo)} para ${anio}. Se sustituirá por el archivo seleccionado.`,
        detalle: archivo.name,
        textoConfirmar: 'Sí, reemplazar',
      });
      if (!confirmado) return;
    }

    this.guardando.set(acta.tipo);
    this.librosCierreService.guardarActa(archivo, anio, acta.tipo).subscribe({
      next: (actualizada) => {
        this.guardando.set(null);
        this.actas.update((lista) =>
          lista.map((a) => (a.tipo === actualizada.tipo ? actualizada : a)),
        );
        this.elegirArchivoActa(acta.tipo, null);
        this.toastService.success('Acta de cierre guardada.');
      },
      error: (err: HttpErrorResponse) => {
        this.guardando.set(null);
        this.toastService.error(mensajeDeError(err) ?? 'No se pudo guardar el acta.');
      },
    });
  }

  etiquetaTipo(tipo: TipoLibro): string {
    return PESTANAS.find((p) => p.clave === tipo)?.etiqueta ?? tipo;
  }

  formatearFecha(valor: string | null): string {
    return formatearFecha(valor);
  }

  // ---- Carga de datos ----

  private cargarAnios(): void {
    this.librosCierreService.anios().subscribe({
      next: (anios) => {
        const actual = this.anio();
        this.anios.set([...new Set([actual, ...anios])].sort((a, b) => b - a));
      },
      error: () => this.toastService.error('No se pudieron cargar los años disponibles.'),
    });
  }

  private cargarResumen(): void {
    const anio = this.anio();
    this.librosCierreService.resumen(anio).subscribe({
      next: (resumen) => this.resumen.set(resumen),
      error: () => this.toastService.error('No se pudo cargar el resumen del año.'),
    });
  }

  private cargarDeclaraciones(): void {
    const anio = this.anio();
    const id = ++this.peticion;
    this.cargando.set(true);
    this.conError.set(false);
    this.librosCierreService
      .declaraciones({
        anio,
        tipo: this.tipo(),
        buscar: this.buscar().trim(),
        ...this.orden(),
        inicio: this.pagina() * this.limite(),
        limite: this.limite(),
      })
      .subscribe({
        next: (pagina) => {
          if (id !== this.peticion) return;
          this.filas.set(pagina.filas);
          this.total.set(pagina.total);
          this.cargando.set(false);
          this.yaCargo.set(true);
        },
        error: () => {
          if (id !== this.peticion) return;
          this.cargando.set(false);
          this.conError.set(true);
          this.toastService.error('No se pudieron cargar las declaraciones.');
        },
      });
  }

  private cargarActas(): void {
    const anio = this.anioActas();
    this.cargandoActas.set(true);
    this.librosCierreService.actas(anio).subscribe({
      next: (actas) => {
        this.actas.set(actas);
        this.cargandoActas.set(false);
      },
      error: () => {
        this.cargandoActas.set(false);
        this.toastService.error('No se pudieron cargar las actas de cierre.');
      },
    });
  }
}
