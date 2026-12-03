import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, DestroyRef, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, SortChangedEvent } from 'ag-grid-community';
import { map } from 'rxjs';
import {
  FilaFiscal,
  ModoFiscal,
  DeclaracionesService,
} from '../../../core/services/declaraciones.service';
import { ToastService } from '../../../core/services/toast.service';
import { AccionFila } from '../../../shared/acciones/menu-acciones';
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
import {
  abrirPdf,
  descargarBlob,
  nombreDeContentDisposition,
} from '../../../shared/utils/descarga';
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

/** Texto de la columna «Documento fiscal» cuando la declaración no tiene documento. */
export const SIN_DOCUMENTO = '—';

interface TextosFiscal {
  titulo: string;
  subtitulo: string;
  archivo: string;
}

export const TEXTOS_FISCAL: Record<ModoFiscal, TextosFiscal> = {
  fiscal: {
    titulo: 'Reporte de Comprobante Fiscal',
    subtitulo: 'Declaraciones con documento SAT pendiente de evidencia',
    archivo: 'fiscal.xlsx',
  },
  aclaraciones: {
    titulo: 'Comprobante Fiscal - Aclaraciones',
    subtitulo: 'Declaraciones con aclaración de comprobante fiscal',
    archivo: 'aclaraciones-fiscal.xlsx',
  },
};

/**
 * Comprobante fiscal y sus aclaraciones: un solo componente; la ruta indica el modo
 * (`data: { modo: 'fiscal' | 'aclaraciones' }`). El servidor manda todas las filas y
 * búsqueda, orden y paginación se hacen en el navegador, como en el padrón.
 */
/** Milisegundos que se espera tras la última tecla antes de filtrar. */
const ESPERA_BUSQUEDA_MS = 300;

@Component({
  selector: 'app-reportes-fiscal',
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
  templateUrl: './fiscal.html',
  styleUrl: './fiscal.scss',
})
export class ReportesFiscal {
  private readonly reportes = inject(DeclaracionesService);
  private readonly toast = inject(ToastService);
  private readonly breakpoints = inject(BreakpointObserver);
  private api: GridApi<FilaFiscal> | null = null;

  protected readonly modo: ModoFiscal =
    inject(ActivatedRoute).snapshot.data['modo'] === 'aclaraciones' ? 'aclaraciones' : 'fiscal';
  protected readonly textos = TEXTOS_FISCAL[this.modo];

  protected readonly filas = signal<FilaFiscal[]>([]);
  protected readonly cargando = signal(true);
  protected readonly yaCargo = signal(false);
  protected readonly conError = signal(false);
  protected readonly exportando = signal(false);
  /** Documento que se está pidiendo a Declaranet (tarda unos segundos). */
  protected readonly abriendo = signal<number | null>(null);
  protected readonly textoBusqueda = signal('');
  protected readonly orden = signal<Orden | null>({ clave: 'nombre', direccion: 'asc' });
  protected readonly pagina = signal(0);
  protected readonly limite = signal(TAMANOS_PAGINA_REPORTE[0]);
  protected readonly tamanosPagina = TAMANOS_PAGINA_REPORTE;
  protected readonly esMedio = toSignal(
    this.breakpoints.observe(CONSULTA_MEDIA).pipe(map((r) => r.matches)),
    { initialValue: false },
  );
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
  // El id de la declaración es único en cada reporte (una fila por declaración).
  protected readonly obtenerIdFila = (p: { data: FilaFiscal }) => String(p.data.id);

  // Tarjetas móviles: las mismas filas que el grid.
  protected readonly idTarjeta = (f: FilaFiscal) => f.id;
  protected readonly tituloTarjeta = (f: FilaFiscal) => nombreFila(f);
  protected readonly subtituloTarjeta = (f: FilaFiscal) => f.curp;
  protected readonly detalleTarjeta = (f: FilaFiscal) => detalleTarjetaReporte(f);
  protected readonly estatusTarjeta = estatusVisual;
  protected readonly inicialesTarjeta = inicialesFila;
  protected readonly accionesTarjeta: AccionFila<FilaFiscal>[] = [
    {
      etiqueta: 'Ver documento',
      icono: 'documento',
      ejecutar: (f) => this.verDocumento(f),
      visible: (f) => f.documentoId !== null,
    },
  ];

  // Ordenado por nombre ascendente de inicio; al final, la columna del documento.
  protected readonly columnas: ColDef<FilaFiscal>[] = [
    ...columnasReporte(false, true),
    {
      colId: 'documento',
      headerName: 'Documento fiscal',
      width: 170,
      headerClass: 'ag-center-aligned-header',
      cellClass: 'celda-centrada',
      minWidth: 160,
      sortable: false,
      valueGetter: () => SIN_DOCUMENTO,
      cellRendererSelector: (p) =>
        p.data?.documentoId
          ? {
              component: BotonIconoCelda,
              params: {
                etiqueta: 'Ver documento',
                icono: 'documento',
                ejecutar: (f: FilaFiscal) => this.verDocumento(f),
                deshabilitado: (f: FilaFiscal) => this.abriendo() === f.documentoId,
              },
            }
          : undefined,
    },
  ] as ColDef<FilaFiscal>[];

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
    this.reportes.fiscal(this.modo).subscribe({
      next: (filas) => {
        // Como el sistema anterior, los textos se muestran en mayúsculas.
        this.filas.set(filas.map(enMayusculas));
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

  protected exportar(): void {
    if (this.exportando()) return;
    this.exportando.set(true);
    this.reportes.excelFiscal(this.modo).subscribe({
      next: (respuesta) => {
        this.exportando.set(false);
        if (respuesta.body) {
          descargarBlob(
            respuesta.body,
            nombreDeContentDisposition(respuesta) ?? this.textos.archivo,
          );
        }
      },
      error: (err: unknown) => {
        this.exportando.set(false);
        this.toast.errorHttp(err, 'No se pudo exportar el reporte.');
      },
    });
  }

  /** Pide el PDF a Declaranet (vía el servidor) y lo abre en otra pestaña. */
  protected verDocumento(fila: FilaFiscal): void {
    const documentoId = fila.documentoId;
    if (documentoId === null || this.abriendo() !== null) return;
    this.abriendo.set(documentoId);
    this.api?.refreshCells({ force: true });
    this.reportes.documentoFiscal(this.modo, documentoId).subscribe({
      next: (blob) => {
        this.abriendo.set(null);
        this.api?.refreshCells({ force: true });
        abrirPdf(blob);
      },
      error: (err: unknown) => {
        this.abriendo.set(null);
        this.api?.refreshCells({ force: true });
        this.toast.errorHttp(err, 'No se pudo obtener el documento de Declaranet.');
      },
    });
  }

  protected alIniciarGrid(evento: GridReadyEvent<FilaFiscal>): void {
    this.api = evento.api;
    ajustarColumnasMedias(this.api, this.esMedio());
  }

  protected alOrdenar(evento: SortChangedEvent<FilaFiscal>): void {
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

const CAMPOS_TEXTO = [
  'nombre',
  'primerApellido',
  'segundoApellido',
  'curp',
  'cargo',
  'dependencia',
  'direccion',
  'departamento',
  'tipoMovimiento',
] as const;

/** Copia de la fila con sus textos en mayúsculas (conserva acentos y ñ). */
export function enMayusculas(f: FilaFiscal): FilaFiscal {
  const copia = { ...f } as Record<string, unknown>;
  for (const campo of CAMPOS_TEXTO) {
    const valor = copia[campo];
    if (typeof valor === 'string') copia[campo] = valor.toLocaleUpperCase('es-MX');
  }
  return copia as unknown as FilaFiscal;
}
