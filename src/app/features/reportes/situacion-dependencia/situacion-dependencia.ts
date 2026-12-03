import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef } from 'ag-grid-community';
import { map } from 'rxjs';
import {
  CatalogosService,
  Dependencia,
  TipoMovimiento,
} from '../../../core/services/catalogos.service';
import {
  FilaDependencia,
  ReporteDependencias,
  ReportesService,
} from '../../../core/services/reportes.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  AG_GRID_COLUMNA_BASE,
  AG_GRID_LOCALE,
  simcgGridTheme,
} from '../../../shared/ag-grid/ag-grid-setup';
import { CeldaDosNiveles } from '../../../shared/ag-grid/celda-dos-niveles';
import { CeldaEstatus } from '../../../shared/ag-grid/celda-estatus';
import { ChipEstatus } from '../../../shared/ag-grid/chip-estatus';
import { Ayuda } from '../../../shared/ayuda/ayuda';
import { BarraAcciones } from '../../../shared/barra/barra-acciones';
import { EstadoError, EstadoVacio } from '../../../shared/estado/estado';
import { RangoFechas } from '../../../shared/rango-fechas/rango-fechas';

/** Valor del selector que pide todas las dependencias. */
export const TODAS = 'TODAS';
/** Valor del selector que pide los cuatro movimientos. */
export const TODOS = 'TODOS';

export const MENSAJE_TODAS_Y_TODOS = 'Seleccionar tipo de movimiento para todas las dependencias.';

const CONSULTA_MOVIL = '(max-width: 767.98px)';

/**
 * Situación de dependencias: por dependencia y tipo de movimiento, cuántos
 * servidores enviaron su declaración y cuántas declaraciones siguen sin envío.
 */
@Component({
  selector: 'app-reportes-situacion-dependencia',
  standalone: true,
  imports: [
    AgGridAngular,
    Ayuda,
    BarraAcciones,
    ChipEstatus,
    EstadoError,
    EstadoVacio,
    RangoFechas,
  ],
  templateUrl: './situacion-dependencia.html',
  styleUrl: './situacion-dependencia.scss',
})
export class ReportesSituacionDependencia {
  private readonly reportes = inject(ReportesService);
  private readonly catalogos = inject(CatalogosService);
  private readonly toast = inject(ToastService);
  private readonly breakpoints = inject(BreakpointObserver);

  protected readonly todas = TODAS;
  protected readonly todos = TODOS;
  protected readonly dependencias = signal<Dependencia[]>([]);
  protected readonly tiposMovimiento = signal<TipoMovimiento[]>([]);
  protected readonly dependencia = signal('');
  protected readonly fechaInicio = signal('');
  protected readonly fechaFin = signal('');
  protected readonly movimiento = signal('');
  protected readonly cargando = signal(false);
  protected readonly conError = signal(false);
  protected readonly catalogosConError = signal(false);
  protected readonly resultado = signal<ReporteDependencias | null>(null);
  protected readonly esMovil = toSignal(
    this.breakpoints.observe(CONSULTA_MOVIL).pipe(map((r) => r.matches)),
    { initialValue: false },
  );

  protected readonly filas = computed(() => this.resultado()?.filas ?? []);
  protected readonly completo = computed(
    () => !!this.dependencia() && !!this.fechaInicio() && !!this.fechaFin() && !!this.movimiento(),
  );

  protected readonly gridTheme = simcgGridTheme;
  protected readonly localeText = AG_GRID_LOCALE;
  protected readonly columnaBase = AG_GRID_COLUMNA_BASE;
  protected readonly obtenerIdFila = (p: { data: FilaDependencia }) =>
    `${p.data.dependenciaId}:${p.data.tipoMovimientoId}`;

  protected readonly columnas: ColDef<FilaDependencia>[] = [
    {
      colId: 'dependencia',
      headerName: 'Dependencia / movimiento',
      minWidth: 240,
      flex: 2.4,
      cellRenderer: CeldaDosNiveles,
      cellRendererParams: {
        principal: (f: FilaDependencia) => f.dependencia,
        secundario: (f: FilaDependencia) => f.movimiento,
      },
    },
    {
      colId: 'periodo',
      headerName: 'Periodo',
      minWidth: 190,
      flex: 1.3,
      valueGetter: (p) => (p.data ? `${p.data.fechaInicio} a ${p.data.fechaFin}` : ''),
    },
    { colId: 'total', headerName: 'Total de servidores', field: 'total', minWidth: 110, flex: 0.8 },
    {
      colId: 'enviado',
      headerName: 'Enviadas',
      cellClass: 'celda-centrada',
      field: 'enviado',
      minWidth: 110,
      flex: 0.8,
      cellRenderer: CeldaEstatus,
      cellRendererParams: {
        estatus: (f: FilaDependencia) => ({ texto: String(f.enviado), tono: 'ok' }),
      },
    },
    {
      colId: 'sinEnvio',
      headerName: 'Sin envío',
      cellClass: 'celda-centrada',
      field: 'sinEnvio',
      minWidth: 110,
      flex: 0.8,
      cellRenderer: CeldaEstatus,
      cellRendererParams: {
        estatus: (f: FilaDependencia) => ({ texto: String(f.sinEnvio), tono: 'error' }),
      },
    },
  ];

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

  protected alCambiar(campo: 'dependencia' | 'movimiento', evento: Event): void {
    this[campo].set((evento.target as HTMLInputElement | HTMLSelectElement).value);
  }

  /** Consulta automática: solo corre cuando los tres filtros están completos. */
  protected generarAuto(): void {
    if (!this.completo()) return;
    this.generar();
  }

  protected generar(): void {
    if (this.cargando()) return;
    if (!this.completo()) {
      this.toast.error('Favor de llenar todos los campos');
      return;
    }
    if (this.dependencia() === TODAS && this.movimiento() === TODOS) {
      this.toast.error(MENSAJE_TODAS_Y_TODOS);
      return;
    }
    this.cargando.set(true);
    this.conError.set(false);
    this.reportes
      .dependencias({
        dependencia: this.dependencia() === TODAS ? TODAS : Number(this.dependencia()),
        fechaInicio: this.fechaInicio(),
        fechaFin: this.fechaFin(),
        movimiento: this.movimiento() === TODOS ? TODOS : Number(this.movimiento()),
      })
      .subscribe({
        next: (resultado) => {
          this.resultado.set(resultado);
          this.cargando.set(false);
        },
        error: (err: unknown) => {
          this.cargando.set(false);
          this.conError.set(true);
          this.toast.errorHttp(err, 'No se pudo consultar el reporte.');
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
