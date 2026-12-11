import { Component, effect, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, SortChangedEvent } from 'ag-grid-community';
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
    archivo: 'comprobante-fiscal.xlsx',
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
@Component({
  selector: 'app-reportes-fiscal',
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
  templateUrl: './fiscal.html',
  styleUrl: '../../../shared/reportes/pagina-tabla.scss',
})
export class ReportesFiscal {
  private readonly reportes = inject(DeclaracionesService);
  private readonly toast = inject(ToastService);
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
  protected readonly esMedio = esMedio();
  protected readonly esMovil = esMovil();

  protected readonly tabla = crearTablaLocal<FilaFiscal, Orden>({
    filas: this.filas,
    filtrar: filtrarFilas,
    ordenar: ordenarFilas,
    ordenInicial: { clave: 'nombre', direccion: 'asc' },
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
        abrirPdf(
          blob,
          `${this.modo === 'fiscal' ? 'comprobante' : 'aclaracion'}-fiscal-${documentoId}.pdf`,
        );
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
    this.tabla.ordenar(ordenDeGrid(evento));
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
