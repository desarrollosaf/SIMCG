import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, SortChangedEvent } from 'ag-grid-community';
import { map } from 'rxjs';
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
import { TAMANOS_PAGINA_REPORTE } from '../../../shared/reportes/reportes-presentacion';

const CONSULTA_MOVIL = '(max-width: 767.98px)';

const SIN_REGISTRO = 'Sin registro';

export type ClaveOrdenServidor = 'nombre';

export interface OrdenServidor {
  clave: ClaveOrdenServidor;
  direccion: 'asc' | 'desc';
}

const sinAcentos = (t: string): string => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const pajares = new WeakMap<ServidorSituacion, string>();

/** Búsqueda por palabras en nombre, CURP, dependencia, dirección y departamento (como el buscador del viejo). */
export function filtrarServidores(filas: ServidorSituacion[], texto: string): ServidorSituacion[] {
  const palabras = sinAcentos(texto.trim()).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return filas;
  return filas.filter((s) => {
    let pajar = pajares.get(s);
    if (pajar === undefined) {
      pajar = sinAcentos(
        [nombreServidor(s), s.curp, s.dependencia, s.direccion, s.departamento]
          .filter(Boolean)
          .join(' '),
      );
      pajares.set(s, pajar);
    }
    return palabras.every((p) => pajar.includes(p));
  });
}

const colador = new Intl.Collator('es', { sensitivity: 'base' });

export function ordenarServidores(
  filas: ServidorSituacion[],
  orden: OrdenServidor | null,
): ServidorSituacion[] {
  if (!orden) return filas;
  const signo = orden.direccion === 'asc' ? 1 : -1;
  return filas
    .map((fila) => ({ fila, v: nombreServidor(fila) }))
    .sort((a, b) => signo * colador.compare(a.v, b.v))
    .map((x) => x.fila);
}

// El orden lo hace el componente sobre todas las filas; el grid no debe reordenar la página.
const SIN_ORDEN_LOCAL = () => 0;

/**
 * Consulta individual por servidor público: lista de servidores y, por cada uno, el PDF con sus
 * declaraciones. La lista llega completa y búsqueda, orden y paginación se hacen en el navegador.
 */
/** Milisegundos que se espera tras la última tecla antes de filtrar. */
const ESPERA_BUSQUEDA_MS = 300;

@Component({
  selector: 'app-reportes-situacion-servidor',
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
    PdfIndividualModal,
  ],
  templateUrl: './situacion-servidor.html',
  styleUrl: './situacion-servidor.scss',
})
export class ReportesSituacionServidor {
  private readonly reportes = inject(ReportesService);
  private readonly toast = inject(ToastService);
  private readonly breakpoints = inject(BreakpointObserver);

  protected readonly filas = signal<ServidorSituacion[]>([]);
  protected readonly cargando = signal(true);
  protected readonly yaCargo = signal(false);
  protected readonly conError = signal(false);
  protected readonly textoBusqueda = signal('');
  // Como el viejo: arranca ordenado por nombre ascendente.
  protected readonly orden = signal<OrdenServidor | null>({ clave: 'nombre', direccion: 'asc' });
  protected readonly pagina = signal(0);
  protected readonly limite = signal(TAMANOS_PAGINA_REPORTE[0]);
  protected readonly servidorPdf = signal<ServidorSituacion | null>(null);
  protected readonly tamanosPagina = TAMANOS_PAGINA_REPORTE;
  protected readonly esMovil = toSignal(
    this.breakpoints.observe(CONSULTA_MOVIL).pipe(map((r) => r.matches)),
    { initialValue: false },
  );

  protected readonly filtradas = computed(() =>
    ordenarServidores(filtrarServidores(this.filas(), this.textoBusqueda()), this.orden()),
  );
  protected readonly total = computed(() => this.filtradas().length);
  protected readonly filasPagina = computed(() => {
    const inicio = this.pagina() * this.limite();
    return this.filtradas().slice(inicio, inicio + this.limite());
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

  private temporizadorBusqueda: ReturnType<typeof setTimeout> | undefined;
  private readonly limpiarTemporizador = inject(DestroyRef).onDestroy(() =>
    clearTimeout(this.temporizadorBusqueda),
  );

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
    const columna = evento.api.getColumnState().find((c) => c.sort);
    this.orden.set(
      columna?.sort
        ? { clave: columna.colId as ClaveOrdenServidor, direccion: columna.sort }
        : null,
    );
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

  protected abrirPdf(servidor: ServidorSituacion): void {
    this.servidorPdf.set(servidor);
  }
}
