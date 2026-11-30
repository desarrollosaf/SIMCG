import { Component, computed, signal, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import Swal from 'sweetalert2';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef } from 'ag-grid-community';
import {
  CampoCarga,
  CargasService,
  EquivalenciaCarga,
  EquivalenciaConfirmada,
  FilaPrevisualizacionServidor,
  NivelAdscripcion,
  OpcionesCargaServidores,
  PrevisualizacionServidores,
} from '../../core/services/cargas.service';
import { ToastService } from '../../core/services/toast.service';
import {
  AG_GRID_COLUMNA_BASE,
  AG_GRID_LOCALE,
  simcgGridTheme,
} from '../../shared/ag-grid/ag-grid-setup';
import { EstadoCelda, EstadoVisual } from '../../shared/ag-grid/estado-celda';
import { Ayuda } from '../../shared/ayuda/ayuda';
import { FileUpload } from '../../shared/file-upload/file-upload';
import { mensajeDeError } from '../../shared/utils/descarga';

export interface ColumnaAyuda {
  nombre: string;
  descripcion: string;
}

const MAX_BYTES_ARCHIVO = 5 * 1024 * 1024; // Mismo límite que el backend.

const ETIQUETA_NIVEL: Record<NivelAdscripcion, string> = {
  dependencia: 'Dependencia',
  direccion: 'Dirección',
  departamento: 'Departamento',
};

/** Clave estable de una equivalencia (nivel, clave, texto y lo que la contiene). */
export const llaveEquivalencia = (e: EquivalenciaCarga): string =>
  `${e.nivel}|${e.clave}|${e.nombre}|${e.contexto}`;

@Component({
  selector: 'app-carga-servidores',
  standalone: true,
  imports: [AgGridAngular, FileUpload, Ayuda],
  templateUrl: './carga-servidores.html',
  styleUrl: './carga-servidores.scss',
})
export class CargaServidores {
  private readonly cargasService = inject(CargasService);
  private readonly toastService = inject(ToastService);

  protected readonly archivo = signal<File | null>(null);
  protected readonly vista = signal<PrevisualizacionServidores | null>(null);
  protected readonly cargando = signal(false);
  protected readonly soloErrores = signal(false);

  /** Columna elegida para cada dato (índice en el archivo; null = ninguna). */
  protected readonly mapeo = signal<Record<string, number | null>>({});
  /** Opción del catálogo elegida para cada texto del archivo (null = sin elegir). */
  protected readonly elecciones = signal<Record<string, number | null>>({});

  protected readonly filasVisibles = computed(() => {
    const filas = this.vista()?.filas ?? [];
    return this.soloErrores() ? filas.filter((f) => f.errores.length > 0) : filas;
  });

  /** Equivalencias que el usuario debe revisar: las pendientes y las que ya confirmó. */
  protected readonly equivalenciasVisibles = computed(() =>
    (this.vista()?.equivalencias ?? []).filter(
      (e) => e.estado !== 'exacta' && e.estado !== 'guardada',
    ),
  );

  protected readonly pendientes = computed(
    () =>
      this.equivalenciasVisibles().filter(
        (e) => e.estado !== 'confirmada' && this.eleccion(e) === null,
      ).length,
  );

  /** Datos que el sistema necesita y que no se encontraron (la dependencia se acepta por id). */
  protected readonly faltantes = computed(() => {
    const v = this.vista();
    if (!v) return [] as CampoCarga[];
    return v.campos.filter((c) => v.faltantes.includes(c.clave));
  });

  /** Columnas detectadas, para el resumen del bloque de columnas. */
  protected readonly detectadas = computed(
    () => this.vista()?.campos.filter((c) => c.indice !== null).length ?? 0,
  );

  /** Hay cambios (columnas o equivalencias) que aún no se reflejan en la previsualización. */
  protected readonly cambiosPendientes = computed(() => {
    const v = this.vista();
    if (!v) return false;
    const mapeo = this.mapeo();
    if (v.campos.some((c) => (mapeo[c.clave] ?? null) !== c.indice)) return true;
    return this.equivalenciasVisibles().some((e) => {
      const elegida = this.eleccion(e);
      if (e.estado === 'confirmada') return elegida !== e.catalogoId;
      return elegida !== null;
    });
  });

  protected readonly extensiones = ['.xlsx', '.xls', '.csv'];
  protected readonly maxBytes = MAX_BYTES_ARCHIVO;
  protected readonly gridTheme = simcgGridTheme;
  protected readonly localeText = AG_GRID_LOCALE;
  protected readonly columnaBase = AG_GRID_COLUMNA_BASE;
  protected readonly columnas: ColDef<FilaPrevisualizacionServidor>[] = this.definirColumnas();

  protected readonly columnasAyuda: ColumnaAyuda[] = [
    {
      nombre: 'Nombre, Primer apellido, Segundo apellido',
      descripcion: 'El segundo apellido es opcional.',
    },
    { nombre: 'C.U.R.P / CURP', descripcion: 'CURP de 18 caracteres.' },
    { nombre: 'R.F.C. y HOMCVE', descripcion: 'RFC de 10 caracteres y homoclave de 3.' },
    {
      nombre: 'Fecha de inicio, Fecha de movimiento',
      descripcion: 'dd/mm/aaaa, o fecha de Excel.',
    },
    { nombre: 'Cargo, Nivel del empleo', descripcion: 'El nivel con formato 00-0.' },
    {
      nombre: 'Dependencia, Dirección, Departamento',
      descripcion:
        'Por nombre (se compara con el catálogo, aunque venga abreviado) o por id del catálogo (dependencia_id, direccion_id, departamento_id). Sus claves (CVE.) ayudan a recordar las equivalencias.',
    },
    { nombre: 'Esta contratado por honorarios', descripcion: 'SI / NO (o 1 / 2).' },
    { nombre: 'CVE. ISSEMYM', descripcion: 'De 1 a 7 dígitos (opcional).' },
    {
      nombre: 'Tipo mov',
      descripcion:
        'Número del tipo de movimiento: 1 Ingreso, 2 Reingreso, 3 Modificación, 4 Conclusión.',
    },
    {
      nombre: 'Obligado',
      descripcion:
        'Opcional. 1 = no obligado (motivo «Otro»); vacío o cualquier otro valor = obligado a declarar.',
    },
  ];

  protected etiquetaNivel(nivel: NivelAdscripcion): string {
    return ETIQUETA_NIVEL[nivel];
  }

  /** Opción elegida para una equivalencia: lo que el usuario cambió o, si no, lo que trae. */
  protected eleccion(e: EquivalenciaCarga): number | null {
    const elegidas = this.elecciones();
    const llave = llaveEquivalencia(e);
    return llave in elegidas ? elegidas[llave] : e.catalogoId;
  }

  protected tituloColumna(indice: number | null): string {
    if (indice === null) return '';
    return this.vista()?.columnas.find((c) => c.indice === indice)?.titulo ?? '';
  }

  alternarSoloErrores(evento: Event): void {
    this.soloErrores.set((evento.target as HTMLInputElement).checked);
  }

  elegirColumna(clave: string, evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.mapeo.update((m) => ({ ...m, [clave]: valor === '' ? null : Number(valor) }));
  }

  elegirOpcion(e: EquivalenciaCarga, evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.elecciones.update((m) => ({
      ...m,
      [llaveEquivalencia(e)]: valor === '' ? null : Number(valor),
    }));
  }

  /** Al cambiar el archivo se descarta la previsualización anterior. */
  alCambiarArchivo(archivo: File | null): void {
    this.archivo.set(archivo);
    this.vista.set(null);
    this.soloErrores.set(false);
    this.mapeo.set({});
    this.elecciones.set({});
  }

  /**
   * «Importar registros»: valida el archivo y, si todos los renglones son válidos, los importa;
   * si hay errores los muestra para corregirlos o importar solo los válidos.
   */
  importar(): void {
    const archivo = this.archivo();
    if (!archivo || this.cargando()) return;
    this.previsualizar(archivo, undefined, true);
  }

  /** Vuelve a previsualizar con las columnas y equivalencias que eligió el usuario. */
  actualizar(): void {
    const archivo = this.archivo();
    if (!archivo || this.cargando()) return;
    this.previsualizar(archivo, this.opciones(), false);
  }

  private previsualizar(
    archivo: File,
    opciones: OpcionesCargaServidores | undefined,
    importarSiEsValido: boolean,
  ): void {
    this.cargando.set(true);
    this.cargasService.previsualizarServidores(archivo, opciones).subscribe({
      next: (vista) => {
        this.vista.set(vista);
        this.soloErrores.set(false);
        this.iniciarElecciones(vista);
        this.cargando.set(false);
        if (importarSiEsValido && vista.listo && vista.total > 0 && vista.conErrores === 0) {
          this.enviar(archivo, undefined);
        }
      },
      error: (err: HttpErrorResponse) => {
        this.cargando.set(false);
        this.toastService.error(mensajeDeError(err) ?? 'No se pudo previsualizar el archivo.');
      },
    });
  }

  // Columnas: se preselecciona la detectada o, si falta, la que el sistema sugiere.
  // Equivalencias: se parte de lo que devolvió el servidor (la sugerencia queda preseleccionada).
  private iniciarElecciones(vista: PrevisualizacionServidores): void {
    const mapeo: Record<string, number | null> = {};
    for (const c of vista.campos) mapeo[c.clave] = c.indice ?? c.sugerencia;
    this.mapeo.set(mapeo);
    this.elecciones.set({});
  }

  /** Columnas y equivalencias elegidas, tal como las recibe el backend. */
  private opciones(): OpcionesCargaServidores {
    const vista = this.vista();
    const equivalencias: EquivalenciaConfirmada[] = [];
    for (const e of vista?.equivalencias ?? []) {
      if (e.estado === 'exacta') continue;
      const elegida = this.eleccion(e);
      if (elegida === null) continue;
      equivalencias.push({
        nivel: e.nivel,
        clave: e.clave,
        nombre: e.nombre,
        contexto: e.contexto,
        catalogoId: elegida,
      });
    }
    return { mapeo: this.mapeo(), equivalencias };
  }

  confirmar(): void {
    const archivo = this.archivo();
    const vista = this.vista();
    if (!archivo || !vista || vista.validas === 0 || this.cargando() || this.cambiosPendientes()) {
      return;
    }

    const omitidos = vista.conErrores;
    Swal.fire({
      title: `¿Cargar ${vista.validas} registros válidos?`,
      text:
        omitidos > 0
          ? `Se omitirán ${omitidos} registros con errores.`
          : 'Todos los registros son válidos.',
      icon: 'question',
      showCancelButton: true,
      reverseButtons: true,
      confirmButtonText: 'Sí, cargar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: 'var(--brand-primary)',
      cancelButtonColor: 'var(--brand-muted)',
    }).then((resultado) => {
      if (!resultado.isConfirmed) return;
      this.enviar(archivo, this.opciones());
    });
  }

  private enviar(archivo: File, opciones: OpcionesCargaServidores | undefined): void {
    this.cargando.set(true);
    this.cargasService.confirmarServidores(archivo, opciones).subscribe({
      next: (res) => {
        this.cargando.set(false);
        this.toastService.success(
          `Se cargaron ${res.insertados} servidores (${res.omitidos} omitidos).`,
        );
        this.alCambiarArchivo(null);
      },
      error: (err: HttpErrorResponse) => {
        this.cargando.set(false);
        const mensaje =
          mensajeDeError(err) ??
          (err.status === 409
            ? 'Hubo cambios desde la previsualización. Vuelve a previsualizar el archivo.'
            : 'No se pudo cargar el archivo.');
        this.toastService.error(mensaje);
      },
    });
  }

  private definirColumnas(): ColDef<FilaPrevisualizacionServidor>[] {
    return [
      { field: 'renglon', headerName: 'Renglón', width: 110 },
      { field: 'curp', headerName: 'CURP', minWidth: 190, flex: 1 },
      { field: 'nombre', headerName: 'Nombre', minWidth: 220, flex: 1.4 },
      {
        headerName: 'Movimiento',
        width: 140,
        valueGetter: (p) =>
          p.data?.accion === 'alta' ? 'Alta' : p.data?.accion === 'movimiento' ? 'Movimiento' : '',
      },
      {
        headerName: 'Estado',
        width: 140,
        cellRenderer: EstadoCelda,
        cellRendererParams: {
          estado: (fila: FilaPrevisualizacionServidor): EstadoVisual =>
            fila.errores.length
              ? { texto: 'Con errores', tono: 'error' }
              : { texto: 'Válido', tono: 'ok' },
        },
      },
      {
        headerName: 'Errores',
        minWidth: 260,
        flex: 2,
        valueGetter: (p) => p.data?.errores.join('; ') ?? '',
        tooltipValueGetter: (p) => p.value as string,
      },
    ];
  }
}
