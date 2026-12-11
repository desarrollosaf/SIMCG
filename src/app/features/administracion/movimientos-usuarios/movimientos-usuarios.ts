import { Component, OnDestroy, computed, effect, inject, signal } from '@angular/core';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent } from 'ag-grid-community';
import {
  AccionAuditoria,
  MovimientosUsuariosService,
  FilaAuditoria,
} from '../../../core/services/movimientos-usuarios.service';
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
import { FiltrosPopover } from '../../../shared/barra/filtros-popover';
import { EstadoError, EstadoVacio } from '../../../shared/estado/estado';
import { Icono } from '../../../shared/icono/icono';
import { Paginador } from '../../../shared/paginador/paginador';
import { RangoFechas, ValorRangoFechas } from '../../../shared/rango-fechas/rango-fechas';
import { descargarBlob, nombreDeContentDisposition } from '../../../shared/utils/descarga';
import { estadoAccion, fechaMovimiento, horaMovimiento } from './movimientos-usuarios-presentacion';
import { CeldaMovimiento } from './celda-movimiento';
import { MovimientoDetalle } from './movimiento-detalle';
import { ESPERA_BUSQUEDA_MS, TAMANOS_PAGINA, esMedio, esMovil } from '../../../shared/tabla/tabla';
import { TablaSkeleton } from '../../../shared/estado/tabla-skeleton';

/** Tipos de acción del filtro, con el nombre que ve el usuario. */
export const ACCIONES: { valor: AccionAuditoria; etiqueta: string }[] = [
  { valor: 'cambios', etiqueta: 'Cambios' },
  { valor: 'altas', etiqueta: 'Altas' },
  { valor: 'bajas', etiqueta: 'Bajas' },
  { valor: 'sesiones', etiqueta: 'Inicios de sesión' },
  { valor: 'accesos', etiqueta: 'Accesos y roles' },
  { valor: 'documentos', etiqueta: 'Actas, oficios y notificaciones' },
];

/**
 * Movimientos de usuarios: bitácora legible de lo que hace cada usuario (altas, cambios, inicios
 * de sesión, accesos, actas, oficios y notificaciones). Son decenas de miles de renglones, así que
 * la búsqueda, los filtros y la paginación los hace el servidor.
 */
@Component({
  selector: 'app-movimientos-usuarios',
  standalone: true,
  imports: [
    TablaSkeleton,
    AgGridAngular,
    Ayuda,
    BarraAcciones,
    ChipEstatus,
    EstadoError,
    EstadoVacio,
    FiltrosPopover,
    Icono,
    MovimientoDetalle,
    Paginador,
    RangoFechas,
  ],
  templateUrl: './movimientos-usuarios.html',
  styleUrl: './movimientos-usuarios.scss',
})
export class MovimientosUsuarios implements OnDestroy {
  private readonly auditoria = inject(MovimientosUsuariosService);
  private readonly toast = inject(ToastService);
  private api: GridApi<FilaAuditoria> | null = null;
  private temporizador: ReturnType<typeof setTimeout> | undefined;
  private peticion = 0;

  protected readonly filas = signal<FilaAuditoria[]>([]);
  protected readonly total = signal(0);
  protected readonly cargando = signal(true);
  protected readonly yaCargo = signal(false);
  protected readonly conError = signal(false);

  /** Texto del buscador (se aplica con espera) y filtros del panel. */
  protected readonly textoBusqueda = signal('');
  protected readonly buscar = signal('');
  protected readonly desde = signal('');
  protected readonly hasta = signal('');
  protected readonly accion = signal<AccionAuditoria | ''>('');
  protected readonly pagina = signal(0);
  protected readonly limite = signal(TAMANOS_PAGINA[0]);
  protected readonly tamanosPagina = TAMANOS_PAGINA;
  protected readonly acciones = ACCIONES;
  protected readonly exportando = signal(false);

  protected readonly filtros = computed(
    () => [this.desde() || this.hasta(), this.accion()].filter((v) => v !== '').length,
  );
  protected readonly hayFiltros = computed(() => this.buscar() !== '' || this.filtros() > 0);

  protected readonly esMovil = esMovil();
  protected readonly esMedio = esMedio();

  protected readonly gridTheme = simcgGridTheme;
  protected readonly localeText = AG_GRID_LOCALE;
  protected readonly columnaBase = AG_GRID_COLUMNA_BASE;
  protected readonly obtenerIdFila = (p: { data: FilaAuditoria }) => String(p.data.id);

  // Tarjetas móviles: los mismos movimientos que el grid.
  protected readonly estadoAccion = estadoAccion;
  protected readonly fechaMovimiento = fechaMovimiento;
  protected readonly horaMovimiento = horaMovimiento;

  protected readonly columnas: ColDef<FilaAuditoria>[] = [
    {
      colId: 'fecha',
      headerName: 'Fecha',
      minWidth: 120,
      flex: 0.9,
      sortable: false,
      cellRenderer: CeldaDosNiveles,
      cellRendererParams: {
        principal: fechaMovimiento,
        secundario: horaMovimiento,
        centrado: true,
      },
    },
    {
      colId: 'accion',
      headerName: 'Acción',
      cellClass: 'celda-centrada',
      minWidth: 130,
      flex: 0.9,
      sortable: false,
      cellRenderer: CeldaEstatus,
      cellRendererParams: { estatus: estadoAccion },
    },
    {
      colId: 'movimiento',
      headerName: 'Movimiento',
      cellClass: 'celda-centrada',
      minWidth: 260,
      flex: 4,
      sortable: false,
      autoHeight: true,
      cellRenderer: CeldaMovimiento,
    },
  ];

  constructor() {
    // Entre 768 y 1100 px se oculta la etiqueta de acción (la frase ya lo dice) para no hacer scroll.
    effect(() => this.api?.setColumnsVisible(['accion'], !this.esMedio()));
    this.cargar();
  }

  ngOnDestroy(): void {
    clearTimeout(this.temporizador);
  }

  protected cargar(): void {
    const id = ++this.peticion;
    this.cargando.set(true);
    this.conError.set(false);
    this.auditoria
      .listar({
        inicio: this.pagina() * this.limite(),
        limite: this.limite(),
        buscar: this.buscar(),
        desde: this.desde(),
        hasta: this.hasta(),
        accion: this.accion(),
      })
      .subscribe({
        next: (pagina) => {
          if (id !== this.peticion) return;
          this.filas.set(pagina.filas);
          this.total.set(pagina.total);
          this.cargando.set(false);
          this.yaCargo.set(true);
          // La página quedó fuera de rango (p. ej. tras un filtro): se va a la última.
          if (pagina.filas.length === 0 && pagina.total > 0 && this.pagina() > 0) {
            this.pagina.set(Math.ceil(pagina.total / this.limite()) - 1);
            this.cargar();
          }
        },
        error: (err: unknown) => {
          if (id !== this.peticion) return;
          this.cargando.set(false);
          this.conError.set(true);
          this.toast.errorHttp(err, 'No se pudo consultar la bitácora de movimientos.');
        },
      });
  }

  protected alIniciarGrid(evento: GridReadyEvent<FilaAuditoria>): void {
    this.api = evento.api;
    this.api.setColumnsVisible(['accion'], !this.esMedio());
  }

  protected alEscribir(evento: Event): void {
    const texto = (evento.target as HTMLInputElement).value;
    this.textoBusqueda.set(texto);
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => {
      this.temporizador = undefined;
      this.aplicar(() => this.buscar.set(texto.trim()));
    }, ESPERA_BUSQUEDA_MS);
  }

  protected limpiarBusqueda(): void {
    clearTimeout(this.temporizador);
    this.temporizador = undefined;
    this.textoBusqueda.set('');
    this.aplicar(() => this.buscar.set(''));
  }

  protected cambiarRango(rango: ValorRangoFechas): void {
    this.aplicar(() => {
      this.desde.set(rango.inicio ?? '');
      this.hasta.set(rango.fin ?? '');
    });
  }

  protected cambiarAccion(evento: Event): void {
    this.aplicar(() =>
      this.accion.set((evento.target as HTMLSelectElement).value as AccionAuditoria | ''),
    );
  }

  /** Quita búsqueda y filtros. */
  protected limpiarFiltros(): void {
    clearTimeout(this.temporizador);
    this.temporizador = undefined;
    this.textoBusqueda.set('');
    this.aplicar(() => {
      this.buscar.set('');
      this.desde.set('');
      this.hasta.set('');
      this.accion.set('');
    });
  }

  /** Excel con todo lo que cumple la búsqueda y los filtros de la pantalla. */
  protected exportar(): void {
    if (this.exportando()) return;
    this.exportando.set(true);
    this.auditoria
      .excel({
        buscar: this.buscar(),
        desde: this.desde(),
        hasta: this.hasta(),
        accion: this.accion(),
      })
      .subscribe({
        next: (respuesta) => {
          this.exportando.set(false);
          if (respuesta.body) {
            descargarBlob(
              respuesta.body,
              nombreDeContentDisposition(respuesta) ?? 'movimientos-de-usuarios.xlsx',
            );
          }
        },
        error: (err: unknown) => {
          this.exportando.set(false);
          this.toast.errorHttp(err, 'No se pudo generar el Excel.');
        },
      });
  }

  protected irAPagina(pagina: number): void {
    this.pagina.set(pagina);
    this.cargar();
  }

  protected cambiarLimite(limite: number): void {
    this.limite.set(limite);
    this.pagina.set(0);
    this.cargar();
  }

  /** Cambia un filtro, vuelve a la primera página y consulta de nuevo. */
  private aplicar(cambio: () => void): void {
    cambio();
    this.pagina.set(0);
    this.cargar();
  }
}
