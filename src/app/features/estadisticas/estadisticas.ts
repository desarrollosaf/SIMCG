import { Component, computed, inject, signal } from '@angular/core';
import {
  CatalogosService,
  Dependencia,
  TipoMovimiento,
} from '../../core/services/catalogos.service';
import { Estadisticas, ReportesService } from '../../core/services/reportes.service';
import { ToastService } from '../../core/services/toast.service';
import { BarraAcciones } from '../../shared/barra/barra-acciones';
import { EstadoError } from '../../shared/estado/estado';
import { Grafica } from '../../shared/grafica/grafica';
import { Icono } from '../../shared/icono/icono';
import {
  descargarBlob,
  formatearFecha,
  nombreDeContentDisposition,
} from '../../shared/utils/descarga';
import {
  SUBTITULO_OFICIOS,
  TITULO_MOVIMIENTOS,
  TITULO_OFICIOS,
  opcionesMovimientos,
  opcionesOficios,
  subtituloMovimientos,
  tablaMovimientos,
  tablaOficios,
} from './graficas-estadisticas';

/** Valor del selector que pide todas las dependencias. */
export const TODAS = 'TODAS';

/**
 * Estadísticas: gráficas de servidores públicos por tipo de movimiento y de
 * oficios en un rango de fechas, con la exportación del Excel general.
 */
@Component({
  selector: 'app-estadisticas',
  standalone: true,
  imports: [BarraAcciones, EstadoError, Grafica, Icono],
  templateUrl: './estadisticas.html',
  styleUrl: './estadisticas.scss',
})
export class EstadisticasPagina {
  private readonly reportes = inject(ReportesService);
  private readonly catalogos = inject(CatalogosService);
  private readonly toast = inject(ToastService);

  protected readonly todas = TODAS;
  protected readonly tituloMovimientos = TITULO_MOVIMIENTOS;
  protected readonly tituloOficios = TITULO_OFICIOS;
  protected readonly subtituloOficios = SUBTITULO_OFICIOS;
  protected readonly formatearFecha = formatearFecha;

  protected readonly fechaInicio = signal('');
  protected readonly fechaFin = signal('');
  protected readonly cargando = signal(false);
  protected readonly conError = signal(false);
  protected readonly datos = signal<Estadisticas | null>(null);

  // Panel «Exportar reporte en Excel».
  protected readonly dependencias = signal<Dependencia[]>([]);
  protected readonly tiposMovimiento = signal<TipoMovimiento[]>([]);
  protected readonly dependencia = signal('');
  protected readonly tipoMovimiento = signal('');
  protected readonly enviados = signal('');
  protected readonly exportando = signal(false);
  protected readonly catalogosConError = signal(false);

  protected readonly subtituloMovimientos = computed(() => {
    const d = this.datos();
    return d ? subtituloMovimientos(d) : '';
  });
  protected readonly opcionesMovimientos = computed(() => {
    const d = this.datos();
    return d ? opcionesMovimientos(d) : null;
  });
  protected readonly tablaMovimientos = computed(() => {
    const d = this.datos();
    return d ? tablaMovimientos(d) : null;
  });
  protected readonly opcionesOficios = computed(() => {
    const d = this.datos();
    return d ? opcionesOficios(d) : null;
  });
  protected readonly tablaOficios = computed(() => {
    const d = this.datos();
    return d ? tablaOficios(d) : null;
  });
  protected readonly excelCompleto = computed(
    () => !!this.dependencia() && !!this.tipoMovimiento() && !!this.enviados(),
  );

  constructor() {
    this.catalogos.dependencias().subscribe({
      next: (lista) => this.dependencias.set(lista),
      error: (err: unknown) => this.falloCatalogo(err),
    });
    this.catalogos.tiposMovimiento().subscribe({
      next: (lista) => this.tiposMovimiento.set(lista),
      error: (err: unknown) => this.falloCatalogo(err),
    });
  }

  protected alCambiar(
    campo: 'fechaInicio' | 'fechaFin' | 'dependencia' | 'tipoMovimiento' | 'enviados',
    evento: Event,
  ): void {
    this[campo].set((evento.target as HTMLInputElement | HTMLSelectElement).value);
  }

  protected generar(): void {
    if (this.cargando()) return;
    if (!this.fechaInicio() || !this.fechaFin()) {
      this.toast.error('Llenar todos los campos');
      return;
    }
    if (this.fechaFin() < this.fechaInicio()) {
      this.toast.error('La fecha de término no puede ser anterior a la de inicio');
      return;
    }
    this.cargando.set(true);
    this.conError.set(false);
    this.reportes.estadisticas(this.fechaInicio(), this.fechaFin()).subscribe({
      next: (datos) => {
        this.datos.set(datos);
        this.cargando.set(false);
      },
      error: (err: unknown) => {
        this.datos.set(null);
        this.cargando.set(false);
        this.conError.set(true);
        this.toast.errorHttp(err, 'No se pudieron generar las gráficas.');
      },
    });
  }

  /** Excel general (el mismo del Reporte General) con el rango de las gráficas. */
  protected generarExcel(): void {
    const datos = this.datos();
    if (this.exportando() || !datos) return;
    if (!this.excelCompleto()) {
      this.toast.error('Llenar todos los campos');
      return;
    }
    this.exportando.set(true);
    this.reportes
      .excelGeneral({
        dependencia: this.dependencia() === TODAS ? TODAS : Number(this.dependencia()),
        fechaInicio: datos.fechaInicio,
        fechaFin: datos.fechaFin,
        tipoMovimientoId: Number(this.tipoMovimiento()),
        enviados: this.enviados() === '1',
      })
      .subscribe({
        next: (respuesta) => {
          this.exportando.set(false);
          if (respuesta.body) {
            descargarBlob(respuesta.body, nombreDeContentDisposition(respuesta) ?? 'general.xlsx');
          }
        },
        error: (err: unknown) => {
          this.exportando.set(false);
          this.toast.errorHttp(err, 'No se pudo generar el reporte.');
        },
      });
  }

  private falloCatalogo(err: unknown): void {
    // Un solo aviso aunque fallen los dos catálogos.
    if (this.catalogosConError()) return;
    this.catalogosConError.set(true);
    this.toast.errorHttp(err, 'No se pudieron cargar los catálogos.');
  }
}
