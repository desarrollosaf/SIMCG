import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, OnDestroy, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent } from 'ag-grid-community';
import { map } from 'rxjs';
import { ROL_ADMINISTRADOR } from '../../../core/access/acceso-por-rol';
import {
  AccionAuditoria,
  MovimientosUsuariosService,
  FilaAuditoria,
  UsuarioAuditoria,
} from '../../../core/services/movimientos-usuarios.service';
import { AuthService } from '../../../core/services/auth.service';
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
import {
  estadoAccion,
  fechaMovimiento,
  horaMovimiento,
  lugarConIp,
} from './movimientos-usuarios-presentacion';
import { CeldaMovimiento } from './celda-movimiento';
import { LugaresModal } from './lugares-modal';
import { MovimientoDetalle } from './movimiento-detalle';

const ESPERA_BUSQUEDA_MS = 350;
const CONSULTA_MOVIL = '(max-width: 767.98px)';
const CONSULTA_MEDIA = '(max-width: 1100px)';
const TAMANOS_PAGINA = [10, 20, 50, 100];

/** Tipos de acción del filtro, con el nombre que ve el usuario. */
export const ACCIONES: { valor: AccionAuditoria; etiqueta: string }[] = [
  { valor: 'cambios', etiqueta: 'Cambios' },
  { valor: 'altas', etiqueta: 'Altas' },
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
    AgGridAngular,
    Ayuda,
    BarraAcciones,
    ChipEstatus,
    EstadoError,
    EstadoVacio,
    FiltrosPopover,
    Icono,
    LugaresModal,
    MovimientoDetalle,
    Paginador,
    RangoFechas,
  ],
  templateUrl: './movimientos-usuarios.html',
  styleUrl: './movimientos-usuarios.scss',
})
export class MovimientosUsuarios implements OnDestroy {
  private readonly auditoria = inject(MovimientosUsuariosService);
  private readonly authService = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly breakpoints = inject(BreakpointObserver);
  private api: GridApi<FilaAuditoria> | null = null;
  private temporizador: ReturnType<typeof setTimeout> | undefined;
  private temporizadorServidor: ReturnType<typeof setTimeout> | undefined;
  private peticion = 0;

  protected readonly filas = signal<FilaAuditoria[]>([]);
  protected readonly total = signal(0);
  protected readonly cargando = signal(true);
  protected readonly yaCargo = signal(false);
  protected readonly conError = signal(false);
  protected readonly usuarios = signal<UsuarioAuditoria[]>([]);

  /** Texto del buscador (se aplica con espera) y filtros del panel. */
  protected readonly textoBusqueda = signal('');
  protected readonly buscar = signal('');
  protected readonly desde = signal('');
  protected readonly hasta = signal('');
  protected readonly accion = signal<AccionAuditoria | ''>('');
  protected readonly usuarioId = signal<number | null>(null);
  /** Servidor público afectado (nombre o CURP): lo que se escribe y lo que ya se aplicó. */
  protected readonly textoServidor = signal('');
  protected readonly servidor = signal('');
  protected readonly pagina = signal(0);
  protected readonly limite = signal(TAMANOS_PAGINA[0]);
  protected readonly tamanosPagina = TAMANOS_PAGINA;
  protected readonly acciones = ACCIONES;
  protected readonly exportando = signal(false);
  protected readonly lugaresAbierto = signal(false);

  /** El catálogo de lugares solo lo administra el Administrador. */
  protected readonly esAdministrador = computed(
    () => this.authService.currentUser()?.roles.includes(ROL_ADMINISTRADOR) ?? false,
  );

  protected readonly filtros = computed(
    () =>
      [this.desde() || this.hasta(), this.accion(), this.servidor(), this.usuarioId()].filter(
        (v) => v !== '' && v !== null,
      ).length,
  );
  protected readonly hayFiltros = computed(() => this.buscar() !== '' || this.filtros() > 0);

  protected readonly esMovil = toSignal(
    this.breakpoints.observe(CONSULTA_MOVIL).pipe(map((r) => r.matches)),
    { initialValue: false },
  );
  protected readonly esMedio = toSignal(
    this.breakpoints.observe(CONSULTA_MEDIA).pipe(map((r) => r.matches)),
    { initialValue: false },
  );

  protected readonly gridTheme = simcgGridTheme;
  protected readonly localeText = AG_GRID_LOCALE;
  protected readonly columnaBase = AG_GRID_COLUMNA_BASE;
  protected readonly obtenerIdFila = (p: { data: FilaAuditoria }) => String(p.data.id);

  // Tarjetas móviles: los mismos movimientos que el grid.
  protected readonly estadoAccion = estadoAccion;
  protected readonly fechaMovimiento = fechaMovimiento;
  protected readonly horaMovimiento = horaMovimiento;
  protected readonly lugarConIp = lugarConIp;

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
      minWidth: 260,
      flex: 4,
      sortable: false,
      autoHeight: true,
      cellRenderer: CeldaMovimiento,
    },
    {
      colId: 'lugar',
      headerName: 'Lugar',
      minWidth: 140,
      flex: 1.1,
      sortable: false,
      autoHeight: true,
      cellRenderer: CeldaDosNiveles,
      cellRendererParams: {
        principal: (f: FilaAuditoria) => f.lugar,
        secundario: (f: FilaAuditoria) => f.ip,
        monoSecundario: true,
        completo: true,
      },
    },
  ];

  constructor() {
    // Entre 768 y 1100 px se oculta la etiqueta de acción (la frase ya lo dice) para no hacer scroll.
    effect(() => this.api?.setColumnsVisible(['accion'], !this.esMedio()));
    this.auditoria.usuarios().subscribe({
      next: (lista) => this.usuarios.set(lista),
      // El filtro por usuario es opcional: sin la lista la pantalla sigue funcionando.
      error: () => this.usuarios.set([]),
    });
    this.cargar();
  }

  ngOnDestroy(): void {
    clearTimeout(this.temporizador);
    clearTimeout(this.temporizadorServidor);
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
        usuarioId: this.usuarioId(),
        servidor: this.servidor(),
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

  /** El servidor público afectado se aplica al terminar de escribir, igual que el buscador. */
  protected escribirServidor(evento: Event): void {
    const texto = (evento.target as HTMLInputElement).value;
    this.textoServidor.set(texto);
    clearTimeout(this.temporizadorServidor);
    this.temporizadorServidor = setTimeout(() => {
      this.temporizadorServidor = undefined;
      this.aplicar(() => this.servidor.set(texto.trim()));
    }, ESPERA_BUSQUEDA_MS);
  }

  protected cambiarUsuario(evento: Event): void {
    const id = Number.parseInt((evento.target as HTMLSelectElement).value, 10);
    this.aplicar(() => this.usuarioId.set(Number.isFinite(id) ? id : null));
  }

  /** Quita búsqueda y filtros. */
  protected limpiarFiltros(): void {
    clearTimeout(this.temporizador);
    clearTimeout(this.temporizadorServidor);
    this.temporizador = undefined;
    this.temporizadorServidor = undefined;
    this.textoBusqueda.set('');
    this.textoServidor.set('');
    this.aplicar(() => {
      this.buscar.set('');
      this.desde.set('');
      this.hasta.set('');
      this.accion.set('');
      this.servidor.set('');
      this.usuarioId.set(null);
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
        usuarioId: this.usuarioId(),
        servidor: this.servidor(),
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

  protected abrirLugares(): void {
    this.lugaresAbierto.set(true);
  }

  protected cerrarLugares(): void {
    this.lugaresAbierto.set(false);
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
