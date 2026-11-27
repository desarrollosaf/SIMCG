import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import type { ECharts } from 'echarts/core';
import { ThemeService } from '../../core/services/theme.service';
import { ToastService } from '../../core/services/toast.service';
import { AccionGeneral, MenuAcciones } from '../acciones/menu-acciones';
import { descargarBlob } from '../utils/descarga';
import { TablaDatos, csvDeTabla, xlsDeTabla } from '../utils/exportar-tabla';
import { bytesDeDataUrl, pdfDeImagenJpeg } from '../utils/pdf-imagen';
import { PALETA_CLARA, Paleta, paletaDelTema } from './paleta';

type Libreria = typeof import('./echarts');

/** Arma las opciones de ECharts: colores del tema actual, o claros y con título dentro de la imagen al exportar. */
export type ConstructorOpciones = (paleta: Paleta, exportando: boolean) => Record<string, unknown>;

/** Ancho fijo de las imágenes exportadas, para que no dependan del tamaño de la pantalla. */
const ANCHO_EXPORTACION = 900;
const ESCALA_EXPORTACION = 2;

let libreria: Promise<Libreria> | undefined;

/** ECharts se baja una sola vez y solo al abrir una página con gráficas. */
function cargarLibreria(): Promise<Libreria> {
  libreria ??= import('./echarts');
  return libreria;
}

/**
 * Gráfica de ECharts con menú «Exportar» (PNG, JPG, SVG, PDF, CSV y XLS).
 * Sigue el tema claro/oscuro; las imágenes exportadas siempre salen en claro.
 */
@Component({
  selector: 'app-grafica',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MenuAcciones],
  templateUrl: './grafica.html',
  styleUrl: './grafica.scss',
})
export class Grafica {
  private readonly toast = inject(ToastService);
  private readonly tema = inject(ThemeService).tema;

  readonly opciones = input.required<ConstructorOpciones>();
  readonly tabla = input.required<TablaDatos>();
  /** Nombre base de los archivos exportados, sin extensión. */
  readonly nombre = input.required<string>();
  /** Descripción para lectores de pantalla. */
  readonly etiqueta = input.required<string>();
  readonly altura = input(380);

  protected readonly lista = signal(false);
  protected readonly conError = signal(false);

  private readonly lienzo = viewChild.required<ElementRef<HTMLDivElement>>('lienzo');
  private grafica: ECharts | undefined;
  private observador: ResizeObserver | undefined;
  private destruido = false;

  protected readonly acciones: AccionGeneral[] = [
    { etiqueta: 'Descargar PNG', icono: 'descargar', ejecutar: () => void this.imagen('png') },
    { etiqueta: 'Descargar JPG', icono: 'descargar', ejecutar: () => void this.imagen('jpg') },
    { etiqueta: 'Descargar SVG', icono: 'descargar', ejecutar: () => void this.svg() },
    { etiqueta: 'Descargar PDF', icono: 'documento', ejecutar: () => void this.pdf() },
    { etiqueta: 'Descargar CSV', icono: 'lista', ejecutar: () => this.csv() },
    { etiqueta: 'Descargar XLS', icono: 'lista', ejecutar: () => this.xls() },
  ];

  constructor() {
    effect(() => {
      const opciones = this.opciones();
      this.tema();
      void this.pintar(opciones);
    });
    inject(DestroyRef).onDestroy(() => {
      this.destruido = true;
      this.observador?.disconnect();
      this.grafica?.dispose();
    });
  }

  private async pintar(opciones: ConstructorOpciones): Promise<void> {
    try {
      const { echarts } = await cargarLibreria();
      if (this.destruido) return;
      const elemento = this.lienzo().nativeElement;
      if (!this.grafica) {
        this.grafica = echarts.init(elemento);
        this.observador = new ResizeObserver(() => this.grafica?.resize());
        this.observador.observe(elemento);
      }
      this.grafica.setOption(opciones(paletaDelTema(elemento), false), true);
      this.conError.set(false);
      this.lista.set(true);
    } catch {
      this.conError.set(true);
    }
  }

  /** Opciones para exportar: tema claro y sin animación. */
  private opcionesExportacion(): Record<string, unknown> {
    return { ...this.opciones()(PALETA_CLARA, true), animation: false };
  }

  private async imagen(tipo: 'png' | 'jpg'): Promise<void> {
    try {
      const url = await this.dataUrl(tipo === 'png' ? 'png' : 'jpeg');
      descargarBlob(new Blob([bytesDeDataUrl(url) as BlobPart]), `${this.nombre()}.${tipo}`);
    } catch {
      this.toast.error('No se pudo exportar la gráfica.');
    }
  }

  /** Imagen de la gráfica en una instancia aparte (tamaño fijo, tema claro). */
  private async dataUrl(tipo: 'png' | 'jpeg'): Promise<string> {
    const { echarts } = await cargarLibreria();
    const contenedor = document.createElement('div');
    const instancia = echarts.init(contenedor, null, {
      renderer: 'canvas',
      width: ANCHO_EXPORTACION,
      height: this.altura(),
    });
    try {
      instancia.setOption(this.opcionesExportacion());
      return instancia.getDataURL({
        type: tipo,
        pixelRatio: ESCALA_EXPORTACION,
        backgroundColor: PALETA_CLARA.fondo,
      });
    } finally {
      instancia.dispose();
    }
  }

  private async svg(): Promise<void> {
    try {
      const { echarts } = await cargarLibreria();
      const instancia = echarts.init(null, null, {
        renderer: 'svg',
        ssr: true,
        width: ANCHO_EXPORTACION,
        height: this.altura(),
      });
      try {
        instancia.setOption(this.opcionesExportacion());
        const contenido = instancia.renderToSVGString();
        descargarBlob(new Blob([contenido], { type: 'image/svg+xml' }), `${this.nombre()}.svg`);
      } finally {
        instancia.dispose();
      }
    } catch {
      this.toast.error('No se pudo exportar la gráfica.');
    }
  }

  private async pdf(): Promise<void> {
    try {
      const jpeg = bytesDeDataUrl(await this.dataUrl('jpeg'));
      const documento = pdfDeImagenJpeg(
        jpeg,
        ANCHO_EXPORTACION * ESCALA_EXPORTACION,
        this.altura() * ESCALA_EXPORTACION,
        ESCALA_EXPORTACION,
      );
      descargarBlob(
        new Blob([documento as BlobPart], { type: 'application/pdf' }),
        `${this.nombre()}.pdf`,
      );
    } catch {
      this.toast.error('No se pudo exportar la gráfica.');
    }
  }

  private csv(): void {
    descargarBlob(
      new Blob([csvDeTabla(this.tabla())], { type: 'text/csv;charset=utf-8' }),
      `${this.nombre()}.csv`,
    );
  }

  private xls(): void {
    descargarBlob(
      new Blob([xlsDeTabla(this.tabla(), this.nombre().slice(0, 31))], {
        type: 'application/vnd.ms-excel;charset=utf-8',
      }),
      `${this.nombre()}.xls`,
    );
  }
}
