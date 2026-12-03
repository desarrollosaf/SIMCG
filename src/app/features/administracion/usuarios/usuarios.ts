import { BreakpointObserver } from '@angular/cdk/layout';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, SortChangedEvent } from 'ag-grid-community';
import { firstValueFrom, map } from 'rxjs';
import { ROLES_SIMCG } from '../../../core/access/acceso-por-rol';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { Candidato, UsuarioAcceso, UsuariosService } from '../../../core/services/usuarios.service';
import { AccionFila, columnaAcciones } from '../../../shared/acciones/acciones-celda';
import {
  AG_GRID_COLUMNA_BASE,
  AG_GRID_LOCALE,
  simcgGridTheme,
} from '../../../shared/ag-grid/ag-grid-setup';
import { CeldaDosNiveles } from '../../../shared/ag-grid/celda-dos-niveles';
import { CeldaEstatus } from '../../../shared/ag-grid/celda-estatus';
import { EstadoVisual } from '../../../shared/ag-grid/estado-celda';
import { ListaTarjetas } from '../../../shared/ag-grid/lista-tarjetas';
import { Ayuda } from '../../../shared/ayuda/ayuda';
import { BarraAcciones } from '../../../shared/barra/barra-acciones';
import { ConfirmacionService } from '../../../shared/confirmacion/confirmacion.service';
import { EstadoError, EstadoVacio } from '../../../shared/estado/estado';
import { Icono } from '../../../shared/icono/icono';
import { Paginador } from '../../../shared/paginador/paginador';
import {
  ENCABEZADO_ADSCRIPCION,
  adscripcionTexto,
  direccionDepartamento,
} from '../../../shared/utils/adscripcion';
import { abrirPdf, descargarBlob } from '../../../shared/utils/descarga';
import {
  OrdenUsuario,
  TAMANOS_PAGINA_USUARIOS,
  filtrarUsuarios,
  ordenarUsuarios,
  rolDe,
} from './usuarios-presentacion';

// Misma regla que CandidatoDto / AccesoDto del backend.
const CURP = /^[A-Z]{4}\d{6}[HMX][A-Z]{5}[A-Z\d]\d$/;

const CONSULTA_MOVIL = '(max-width: 767.98px)';

export type PestanaUsuarios = 'acceso' | 'usuarios';

const PESTANAS: { clave: PestanaUsuarios; etiqueta: string }[] = [
  { clave: 'usuarios', etiqueta: 'Usuarios con acceso' },
  { clave: 'acceso', etiqueta: 'Dar acceso' },
];

const tonoRol = (u: UsuarioAcceso): EstadoVisual => ({
  texto: rolDe(u) || 'Sin rol',
  tono: u.roles.includes('Administrador') ? 'info' : 'neutro',
});

/** Milisegundos que se espera tras la última tecla antes de filtrar. */
const ESPERA_BUSQUEDA_MS = 300;

@Component({
  selector: 'app-usuarios',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    RouterLink,
    AgGridAngular,
    Ayuda,
    BarraAcciones,
    EstadoError,
    EstadoVacio,
    Icono,
    ListaTarjetas,
    Paginador,
  ],
  templateUrl: './usuarios.html',
  styleUrl: './usuarios.scss',
})
export class Usuarios {
  private readonly fb = inject(FormBuilder);
  private readonly usuariosService = inject(UsuariosService);
  private readonly authService = inject(AuthService);
  private readonly toastService = inject(ToastService);
  private readonly confirmacion = inject(ConfirmacionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly breakpoints = inject(BreakpointObserver);

  protected readonly pestanas = PESTANAS;
  protected readonly roles = ROLES_SIMCG;

  /** La pestaña vive en la URL (?pestana=acceso) para poder recargar o compartir el enlace. */
  protected readonly pestana = toSignal(
    this.route.queryParamMap.pipe(
      map((p): PestanaUsuarios => (p.get('pestana') === 'acceso' ? 'acceso' : 'usuarios')),
    ),
    { initialValue: 'usuarios' as PestanaUsuarios },
  );

  // Dar acceso
  protected readonly candidato = signal<Candidato | null>(null);
  protected readonly buscando = signal(false);
  protected readonly guardando = signal(false);
  protected readonly formBusqueda = this.fb.nonNullable.group({
    curp: ['', [Validators.required, Validators.pattern(CURP)]],
  });
  protected readonly formRol = this.fb.nonNullable.group({
    rol: ['', [Validators.required]],
  });

  // Usuarios con acceso
  protected readonly usuarios = signal<UsuarioAcceso[]>([]);
  protected readonly cargando = signal(true);
  protected readonly yaCargo = signal(false);
  protected readonly conError = signal(false);
  protected readonly textoBusqueda = signal('');
  protected readonly orden = signal<OrdenUsuario | null>({ clave: 'nombre', direccion: 'asc' });
  protected readonly pagina = signal(0);
  protected readonly limite = signal(TAMANOS_PAGINA_USUARIOS[0]);
  protected readonly tamanosPagina = TAMANOS_PAGINA_USUARIOS;
  protected readonly esMovil = toSignal(
    this.breakpoints.observe(CONSULTA_MOVIL).pipe(map((r) => r.matches)),
    { initialValue: false },
  );

  protected readonly filtradas = computed(() =>
    ordenarUsuarios(filtrarUsuarios(this.usuarios(), this.textoBusqueda()), this.orden()),
  );
  protected readonly total = computed(() => this.filtradas().length);
  protected readonly filasPagina = computed(() => {
    const inicio = this.pagina() * this.limite();
    return this.filtradas().slice(inicio, inicio + this.limite());
  });

  protected readonly gridTheme = simcgGridTheme;
  protected readonly localeText = AG_GRID_LOCALE;
  protected readonly columnaBase = AG_GRID_COLUMNA_BASE;
  protected readonly obtenerIdFila = (p: { data: UsuarioAcceso }) => String(p.data.id);

  protected readonly acciones: AccionFila<UsuarioAcceso>[] = [
    { etiqueta: 'Ver ficha', icono: 'documento', ejecutar: (u) => this.verFicha(u) },
    {
      etiqueta: 'Cambiar rol',
      icono: 'editar',
      ejecutar: (u) => this.cambiarRol(u),
      visible: (u) => !!u.curp && !this.esUsuarioActual(u),
    },
    {
      etiqueta: 'Dar de baja',
      icono: 'usuarioX',
      peligro: true,
      ejecutar: (u) => void this.baja(u),
      visible: (u) => !this.esUsuarioActual(u),
    },
  ];

  // Tarjetas móviles: las mismas filas que el grid.
  protected readonly idTarjeta = (u: UsuarioAcceso) => u.id;
  protected readonly tituloTarjeta = (u: UsuarioAcceso) => u.nombre;
  protected readonly subtituloTarjeta = (u: UsuarioAcceso) => u.curp;
  protected readonly detalleTarjeta = (u: UsuarioAcceso) =>
    [adscripcionTexto(u.dependencia, u.direccion, u.departamento), u.email]
      .filter(Boolean)
      .join(' · ');
  protected readonly estatusTarjeta = tonoRol;

  // Como en el padrón: el orden lo hace el componente sobre todas las filas.
  protected readonly columnas: ColDef<UsuarioAcceso>[] = [
    {
      colId: 'nombre',
      headerName: 'Usuario',
      minWidth: 200,
      flex: 2,
      sort: 'asc',
      sortable: true,
      comparator: () => 0,
      cellRenderer: CeldaDosNiveles,
      autoHeight: true,
      cellRendererParams: {
        avatar: true,
        completo: true,
        principal: (u: UsuarioAcceso) => u.nombre,
        secundario: (u: UsuarioAcceso) => [u.curp, u.email].filter(Boolean).join('\n'),
      },
    },
    {
      colId: 'dependencia',
      headerName: ENCABEZADO_ADSCRIPCION,
      minWidth: 200,
      flex: 2,
      sortable: false,
      cellRenderer: CeldaDosNiveles,
      autoHeight: true,
      cellRendererParams: {
        completo: true,
        principal: (u: UsuarioAcceso) => u.dependencia,
        secundario: (u: UsuarioAcceso) => direccionDepartamento(u.direccion, u.departamento),
        ayuda: (u: UsuarioAcceso) => adscripcionTexto(u.dependencia, u.direccion, u.departamento),
      },
    },
    {
      colId: 'rol',
      headerName: 'Rol',
      cellClass: 'celda-centrada',
      minWidth: 140,
      flex: 1,
      sortable: true,
      comparator: () => 0,
      cellRenderer: CeldaEstatus,
      cellRendererParams: { estatus: tonoRol },
    },
    columnaAcciones(this.acciones),
  ];

  private temporizadorBusqueda: ReturnType<typeof setTimeout> | undefined;
  private readonly limpiarTemporizador = inject(DestroyRef).onDestroy(() =>
    clearTimeout(this.temporizadorBusqueda),
  );

  constructor() {
    this.cargar();
  }

  // ───── Pestañas ─────

  protected seleccionarPestana(clave: PestanaUsuarios): void {
    if (clave === this.pestana()) return;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { pestana: clave === 'usuarios' ? null : clave },
      queryParamsHandling: 'merge',
    });
  }

  /** Navegación con flechas entre pestañas (patrón WAI-ARIA tabs). */
  protected alTeclaPestana(evento: KeyboardEvent, indice: number): void {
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
    this.seleccionarPestana(PESTANAS[destino].clave);
    const tabs = (evento.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLElement>(
      '[role="tab"]',
    );
    tabs?.[destino]?.focus();
  }

  // ───── Dar acceso ─────

  /** Muestra en mayúsculas lo que se captura, como lo normaliza el backend. */
  protected mayusculas(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const valor = campo.value.toUpperCase();
    this.formBusqueda.controls.curp.setValue(valor, { emitEvent: false });
    campo.value = valor;
    // Un resultado anterior ya no corresponde a lo que se está escribiendo.
    this.candidato.set(null);
  }

  protected curpInvalida(): boolean {
    const c = this.formBusqueda.controls.curp;
    return c.invalid && (c.touched || c.dirty);
  }

  protected buscar(): void {
    if (this.formBusqueda.invalid || this.buscando()) {
      this.formBusqueda.markAllAsTouched();
      return;
    }
    this.buscando.set(true);
    this.candidato.set(null);
    this.usuariosService.candidato(this.formBusqueda.controls.curp.value.trim()).subscribe({
      next: (candidato) => {
        this.buscando.set(false);
        this.candidato.set(candidato);
        this.formRol.reset({ rol: candidato.rol ?? '' });
      },
      error: (err: HttpErrorResponse) => {
        this.buscando.set(false);
        this.toastService.error(this.mensaje(err) ?? 'No se pudo buscar al servidor público.');
      },
    });
  }

  /** Admite elegir rol quien tiene cuenta, está activo y no es el propio administrador. */
  protected puedeAsignar(c: Candidato): boolean {
    return (c.estado === 'SIN_ACCESO' || c.estado === 'CON_ACCESO') && !c.esPropio;
  }

  protected darAcceso(): void {
    const c = this.candidato();
    if (!c || !this.puedeAsignar(c) || this.formRol.invalid || this.guardando()) {
      this.formRol.markAllAsTouched();
      return;
    }
    const rol = this.formRol.controls.rol.value;
    const cambio = c.estado === 'CON_ACCESO';
    this.guardando.set(true);

    this.usuariosService.darAcceso({ curp: c.curp, rol }).subscribe({
      next: (usuario) => {
        this.guardando.set(false);
        this.toastService.success(
          cambio
            ? `${usuario.nombre} ahora tiene el rol ${rol}.`
            : `${usuario.nombre} ya tiene acceso con el rol ${rol}.`,
        );
        this.limpiarBusqueda();
        this.cargar();
        void this.ofrecerFicha(usuario);
      },
      error: (err: HttpErrorResponse) => {
        this.guardando.set(false);
        this.toastService.error(this.mensaje(err) ?? 'No se pudo dar acceso. Intenta de nuevo.');
      },
    });
  }

  protected limpiarBusqueda(): void {
    this.formBusqueda.reset({ curp: '' });
    this.formRol.reset({ rol: '' });
    this.candidato.set(null);
  }

  /** Desde la lista: abre «Dar acceso» con la CURP del usuario ya buscada para cambiarle el rol. */
  protected cambiarRol(usuario: UsuarioAcceso): void {
    if (!usuario.curp) return;
    this.formBusqueda.controls.curp.setValue(usuario.curp);
    this.seleccionarPestana('acceso');
    this.buscar();
  }

  // ───── Fichas ─────

  /** Abre la ficha en una pestaña nueva; si no tiene folio, el backend lo crea. */
  protected verFicha(usuario: UsuarioAcceso): void {
    this.usuariosService.ficha(usuario.id).subscribe({
      next: (blob) => abrirPdf(blob),
      error: (err: HttpErrorResponse) => this.errorFicha(err),
    });
  }

  /** Tras dar acceso se ofrece bajar la ficha (ficha.pdf), como hacía el sistema viejo. */
  protected async ofrecerFicha(usuario: UsuarioAcceso): Promise<void> {
    const aceptado = await this.confirmacion.confirmar({
      tipo: 'exito',
      titulo: 'Acceso otorgado',
      mensaje: `¿Quieres descargar la ficha de registro de ${usuario.nombre}?`,
      textoConfirmar: 'Descargar ficha',
      textoCancelar: 'Ahora no',
    });
    if (!aceptado) return;

    this.usuariosService.ficha(usuario.id).subscribe({
      next: (blob) => descargarBlob(blob, 'ficha.pdf'),
      error: (err: HttpErrorResponse) => this.errorFicha(err),
    });
  }

  private errorFicha(err: HttpErrorResponse): void {
    this.toastService.error(this.mensaje(err) ?? 'No se pudo generar la ficha.');
  }

  // ───── Usuarios con acceso ─────

  /** Si aún no se conoce al usuario en sesión no se oculta nada: el backend rechaza la auto-baja. */
  private esUsuarioActual(usuario: UsuarioAcceso): boolean {
    const actual = this.authService.currentUser();
    return actual != null && Number(actual.id) === Number(usuario.id);
  }

  protected async baja(usuario: UsuarioAcceso): Promise<void> {
    try {
      const confirmado = await this.confirmacion.confirmar({
        tipo: 'peligro',
        titulo: '¿Dar de baja este usuario?',
        mensaje: `${usuario.nombre} perderá el acceso al sistema.`,
        textoConfirmar: 'Sí, dar de baja',
        alConfirmar: () => firstValueFrom(this.usuariosService.baja(usuario.id)),
      });
      if (!confirmado) return;
      this.toastService.success('Usuario dado de baja.');
      this.cargar();
    } catch (error) {
      this.toastService.error(
        this.mensaje(error as HttpErrorResponse) ?? 'No se pudo dar de baja al usuario.',
      );
    }
  }

  protected alOrdenar(evento: SortChangedEvent<UsuarioAcceso>): void {
    const columna = evento.api.getColumnState().find((c) => c.sort);
    this.orden.set(
      columna?.sort
        ? { clave: columna.colId as OrdenUsuario['clave'], direccion: columna.sort }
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

  protected cargar(): void {
    this.cargando.set(true);
    this.conError.set(false);
    this.usuariosService.listar().subscribe({
      next: (usuarios) => {
        this.usuarios.set(usuarios);
        this.cargando.set(false);
        this.yaCargo.set(true);
      },
      error: (err: unknown) => {
        this.cargando.set(false);
        this.conError.set(true);
        this.toastService.errorHttp(err, 'No se pudieron cargar los usuarios.');
      },
    });
  }

  private mensaje(err: HttpErrorResponse): string | null {
    const mensaje = err.error?.message;
    if (Array.isArray(mensaje)) return mensaje.join(' ');
    return typeof mensaje === 'string' ? mensaje : null;
  }
}
