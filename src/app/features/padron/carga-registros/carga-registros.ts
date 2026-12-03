import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Subscription, firstValueFrom } from 'rxjs';
import { AgGridAngular } from 'ag-grid-angular';
import {
  ColDef,
  GridApi,
  GridReadyEvent,
  RowSelectionOptions,
  SelectionChangedEvent,
} from 'ag-grid-community';
import {
  CampoCarga,
  CargaRegistrosService,
  FilaPrevisualizacionServidor,
  PrevisualizacionArchivo,
  ResultadoCargaVarios,
  SeleccionArchivo,
} from '../../../core/services/carga-registros.service';
import { ConfirmacionService } from '../../../shared/confirmacion/confirmacion.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  AG_GRID_COLUMNA_BASE,
  AG_GRID_LOCALE,
  simcgGridTheme,
} from '../../../shared/ag-grid/ag-grid-setup';
import { CeldaDosNiveles } from '../../../shared/ag-grid/celda-dos-niveles';
import { EncabezadoArchivo, ResumenGrupo } from './encabezado-archivo';
import { EstadoCelda, EstadoVisual } from '../../../shared/ag-grid/estado-celda';
import { Ayuda } from '../../../shared/ayuda/ayuda';
import { FileUpload, formatearTamano } from '../../../shared/file-upload/file-upload';
import { Icono } from '../../../shared/icono/icono';
import { ENCABEZADO_ADSCRIPCION } from '../../../shared/utils/adscripcion';
import { formatearFecha, mensajeDeError } from '../../../shared/utils/descarga';

export interface ColumnaAyuda {
  nombre: string;
  descripcion: string;
}

export type FiltroEstado = 'todos' | 'avisos' | 'no_pasan' | 'registrados';

type FilaBase = FilaPrevisualizacionServidor;

/** Renglón de un archivo, ya combinado con los de los demás. */
export type Fila = FilaBase & {
  /** Identificador único del renglón en la tabla combinada. */
  clave: string;
  archivoId: number;
  archivo: string;
  /** Solo en los encabezados de grupo (una fila falsa por archivo). */
  grupo?: ResumenGrupo;
};

export type EstadoArchivo = 'analizando' | 'listo' | 'faltan' | 'error';

export interface ArchivoCarga {
  id: number;
  archivo: File;
  estado: EstadoArchivo;
  /** Último análisis del archivo (se conserva mientras se vuelve a analizar el conjunto). */
  vista: PrevisualizacionArchivo | null;
  mensaje: string | null;
  /** Columna elegida para cada dato faltante (índice en el archivo; null = sin elegir). */
  mapeo: Record<string, number | null>;
  /** Columnas ya enviadas al backend tras «Volver a analizar». */
  mapeoAplicado: Record<string, number | null> | null;
}

export interface ResumenArchivo {
  total: number;
  pasan: number;
  conAvisos: number;
  noPasan: number;
  yaRegistradas: number;
}

/** Color de la pastilla «Listo» de un archivo según cómo salieron sus renglones. */
export function tonoListo(r: ResumenArchivo): 'ok' | 'aviso' | 'error' {
  if (r.noPasan === 0) return 'ok';
  return r.pasan > 0 ? 'aviso' : 'error';
}

/** Resumen en una línea de un archivo: «33 filas · 30 pasan · 3 no pasan · 2 ya registradas». */
export function resumenTexto(r: ResumenArchivo): string {
  const partes = [plural(r.total, 'fila', 'filas')];
  if (r.yaRegistradas < r.total) {
    if (r.pasan > 0) partes.push(`${r.pasan} ${r.pasan === 1 ? 'pasa' : 'pasan'}`);
    if (r.noPasan > 0) partes.push(`${r.noPasan} no ${r.noPasan === 1 ? 'pasa' : 'pasan'}`);
  }
  if (r.yaRegistradas > 0) {
    partes.push(`${r.yaRegistradas} ${r.yaRegistradas === 1 ? 'ya registrada' : 'ya registradas'}`);
  }
  return partes.join(' · ');
}

export interface MotivoCuenta {
  texto: string;
  cantidad: number;
}

/** Motivos por los que no pasan los renglones, agrupados y del más al menos frecuente. */
export function motivosNoPasan(filas: FilaBase[]): MotivoCuenta[] {
  const cuenta = new Map<string, number>();
  for (const f of filas) {
    if (pasa(f) || f.yaRegistrado) continue;
    for (const e of new Set(f.errores)) cuenta.set(e, (cuenta.get(e) ?? 0) + 1);
  }
  return [...cuenta.entries()]
    .map(([texto, cantidad]) => ({ texto, cantidad }))
    .sort((a, b) => b.cantidad - a.cantidad || a.texto.localeCompare(b.texto, 'es'));
}

const sinAcentos = (t: string): string => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Texto sobre el que busca el buscador de la tabla (archivo, persona, adscripción, estado, detalle). */
export function textoDeBusqueda(f: Fila): string {
  return sinAcentos(
    [
      f.archivo,
      `renglon ${f.renglon}`,
      f.nombre,
      f.curp,
      f.datos?.dependencia,
      subAdscripcionDe(f),
      f.datos?.tipoMovimiento,
      estadoDe(f).texto,
      ...detallesDe(f),
    ]
      .filter(Boolean)
      .join(' '),
  );
}

/** Fila falsa que hace de encabezado del archivo (a todo lo ancho). */
export function encabezadoDe(f: Fila, grupo: ResumenGrupo): Fila {
  return {
    renglon: 0,
    curp: null,
    nombre: null,
    accion: null,
    errores: [],
    avisos: [],
    datos: null,
    clave: `g-${f.archivoId}`,
    archivoId: f.archivoId,
    archivo: f.archivo,
    grupo,
  };
}

const MAX_BYTES_ARCHIVO = 5 * 1024 * 1024; // Mismo límite que el backend.
const FUENTES_IGNORADAS = new Set<string>([
  'api',
  'rowDataChanged',
  'selectableChanged',
  'gridInitializing',
  'filterChanged',
  'rowGroupChanged',
]);

export { formatearFecha };

export const pasa = (f: FilaBase): boolean => f.errores.length === 0;

/** Estado de un renglón: pasa, pasa con avisos o no pasa. */
export function estadoDe(f: FilaBase): EstadoVisual {
  if (f.yaRegistrado) return { texto: 'Ya registrado', tono: 'neutro' };
  if (f.errores.length > 0) return { texto: 'No pasa', tono: 'error' };
  if (f.avisos.length > 0) return { texto: 'Pasa con avisos', tono: 'aviso' };
  return { texto: 'Pasa', tono: 'ok' };
}

/** Motivos (errores primero, luego avisos) de un renglón. */
export const detallesDe = (f: FilaBase): string[] => [...f.errores, ...f.avisos];

/** Dirección y departamento en una sola línea. */
export function subAdscripcionDe(f: FilaBase): string {
  return [f.datos?.direccion, f.datos?.departamento].filter(Boolean).join(' · ');
}

/** Texto en singular o plural según la cantidad. */
export const plural = (n: number, uno: string, varios: string): string =>
  `${n} ${n === 1 ? uno : varios}`;

/** Une los renglones de los archivos analizados, en orden de archivo y renglón. */
export function combinarFilas(archivos: readonly ArchivoCarga[]): Fila[] {
  const salida: Fila[] = [];
  for (const a of archivos) {
    if (!a.vista?.listo) continue;
    for (const f of a.vista.filas) {
      salida.push({
        ...f,
        clave: `${a.id}-${f.renglon}`,
        archivoId: a.id,
        archivo: a.archivo.name,
      });
    }
  }
  return salida;
}

/** Milisegundos que se espera tras la última tecla antes de filtrar. */
const ESPERA_BUSQUEDA_MS = 300;

@Component({
  selector: 'app-carga-registros',
  standalone: true,
  imports: [AgGridAngular, FileUpload, Ayuda, Icono],
  templateUrl: './carga-registros.html',
  styleUrl: './carga-registros.scss',
})
export class CargaRegistros implements OnDestroy {
  private readonly cargaRegistrosService = inject(CargaRegistrosService);
  private readonly toastService = inject(ToastService);
  private readonly confirmacion = inject(ConfirmacionService);

  protected readonly archivos = signal<ArchivoCarga[]>([]);
  protected readonly importando = signal(false);
  protected readonly resultado = signal<ResultadoCargaVarios | null>(null);

  /** Renglones válidos que el usuario desmarcó (por clave). */
  protected readonly excluidos = signal<ReadonlySet<string>>(new Set());
  protected readonly filtro = signal<FiltroEstado>('todos');
  protected readonly busqueda = signal('');
  private temporizadorBusqueda: ReturnType<typeof setTimeout> | undefined;

  private siguienteId = 0;
  private suscripcion: Subscription | null = null;
  private api: GridApi<Fila> | null = null;
  private sincronizando = false;

  protected readonly analizando = computed(() =>
    this.archivos().some((a) => a.estado === 'analizando'),
  );
  protected readonly ocupado = computed(() => this.analizando() || this.importando());

  protected readonly archivosListos = computed(() =>
    this.archivos().filter(
      (a) => a.estado === 'listo' || (a.estado === 'analizando' && a.vista?.listo),
    ),
  );

  protected readonly filas = computed(() => combinarFilas(this.archivos()));

  protected readonly resumenes = computed(() => {
    const mapa = new Map<number, ResumenArchivo>();
    for (const f of this.filas()) {
      const r = mapa.get(f.archivoId) ?? {
        total: 0,
        pasan: 0,
        conAvisos: 0,
        noPasan: 0,
        yaRegistradas: 0,
      };
      r.total++;
      if (f.yaRegistrado) r.yaRegistradas++;
      else if (pasa(f)) {
        r.pasan++;
        if (f.avisos.length > 0) r.conAvisos++;
      } else r.noPasan++;
      mapa.set(f.archivoId, r);
    }
    return mapa;
  });

  /** Motivos de los renglones que no pasan, por archivo. */
  protected readonly motivos = computed(() => {
    const porArchivo = new Map<number, FilaBase[]>();
    for (const f of this.filas()) {
      const lista = porArchivo.get(f.archivoId) ?? [];
      lista.push(f);
      porArchivo.set(f.archivoId, lista);
    }
    return new Map([...porArchivo].map(([id, fs]) => [id, motivosNoPasan(fs)] as const));
  });

  /** Renglones que pasan en todos los archivos (los que se pueden seleccionar). */
  protected readonly totalPasan = computed(
    () => this.filas().filter((f) => !f.yaRegistrado && pasa(f)).length,
  );

  protected readonly seleccionados = computed(() => {
    const excluidos = this.excluidos();
    return this.filas().filter((f) => pasa(f) && !excluidos.has(f.clave));
  });

  protected readonly porAgregar = computed(() => {
    const sel = this.seleccionados();
    return {
      altas: sel.filter((f) => f.accion === 'alta').length,
      movimientos: sel.filter((f) => f.accion !== 'alta').length,
      archivos: new Set(sel.map((f) => f.archivoId)).size,
    };
  });

  /** Renglones que muestra la tabla según el filtro de estado y el buscador. */
  protected readonly filasVisibles = computed(() => {
    const f = this.filtro();
    const texto = sinAcentos(this.busqueda().trim());
    return this.filas().filter(
      (x) =>
        (f === 'avisos'
          ? pasa(x) && x.avisos.length > 0
          : f === 'no_pasan'
            ? !pasa(x) && !x.yaRegistrado
            : f === 'registrados'
              ? !!x.yaRegistrado
              : true) &&
        (texto === '' || textoDeBusqueda(x).includes(texto)),
    );
  });

  /** Archivos cuyos renglones están ocultos (colapsados). */
  protected readonly colapsados = signal<ReadonlySet<number>>(new Set());
  /** Con una columna ordenada se muestran los renglones seguidos, sin encabezados de archivo. */
  protected readonly ordenado = signal(false);

  /** Con más de un archivo hay encabezados de grupo y botones para colapsar. */
  protected readonly variosArchivos = computed(() => this.archivosListos().length > 1);
  protected readonly conEncabezados = computed(() => this.variosArchivos() && !this.ordenado());

  /** Datos de la tabla: renglones visibles, con un encabezado por archivo cuando aplica. */
  protected readonly datosGrid = computed<Fila[]>(() => {
    const visibles = this.filasVisibles();
    if (!this.conEncabezados()) return visibles;
    const resumenes = this.resumenes();
    const colapsados = this.colapsados();
    const salida: Fila[] = [];
    let actual = -1;
    for (const f of visibles) {
      const r = resumenes.get(f.archivoId);
      if (f.archivoId !== actual) {
        actual = f.archivoId;
        salida.push(
          encabezadoDe(f, {
            total: r?.total ?? 0,
            pasan: r?.pasan ?? 0,
            conAvisos: r?.conAvisos ?? 0,
            noPasan: r?.noPasan ?? 0,
            yaRegistradas: r?.yaRegistradas ?? 0,
            colapsado: colapsados.has(f.archivoId),
          }),
        );
      }
      if (!colapsados.has(f.archivoId)) salida.push(f);
    }
    return salida;
  });

  protected readonly extensiones = ['.xlsx', '.xls', '.csv'];
  protected readonly maxBytes = MAX_BYTES_ARCHIVO;
  protected readonly gridTheme = simcgGridTheme;
  protected readonly localeText = AG_GRID_LOCALE;
  protected readonly columnaBase = AG_GRID_COLUMNA_BASE;
  protected readonly tamano = formatearTamano;
  protected readonly tonoListo = tonoListo;
  protected readonly plural = plural;
  protected readonly resumenTexto = resumenTexto;
  protected readonly seleccionFilas: RowSelectionOptions<Fila> = {
    mode: 'multiRow',
    checkboxes: true,
    headerCheckbox: true,
    enableClickSelection: false,
    isRowSelectable: (nodo) => !!nodo.data && !nodo.data.grupo && pasa(nodo.data),
  };
  protected readonly columnas: ColDef<Fila>[] = this.definirColumnas();
  protected readonly esEncabezado = (p: { rowNode: { data?: Fila } }): boolean =>
    !!p.rowNode.data?.grupo;
  protected readonly encabezadoRenderer = EncabezadoArchivo;
  protected readonly paramsEncabezado = { alternar: (id: number) => this.alternarArchivo(id) };
  protected readonly alturaFila = (p: { data: Fila | undefined }): number | undefined =>
    p.data?.grupo ? 40 : undefined;
  protected readonly idFila = (p: { data: Fila }): string => p.data.clave;

  protected readonly filtros: { valor: FiltroEstado; etiqueta: string }[] = [
    { valor: 'todos', etiqueta: 'Todos' },
    { valor: 'avisos', etiqueta: 'Con avisos' },
    { valor: 'no_pasan', etiqueta: 'No pasan' },
    { valor: 'registrados', etiqueta: 'Ya registrados' },
  ];

  protected readonly columnasAyuda: ColumnaAyuda[] = [
    { nombre: 'C.U.R.P / CURP', descripcion: 'Obligatoria. Identifica al servidor público.' },
    {
      nombre: 'Tipo mov',
      descripcion: 'Obligatoria. 1 Ingreso, 2 Reingreso, 3 Modificación, 4 Conclusión.',
    },
    {
      nombre: 'Fecha de movimiento',
      descripcion: 'Obligatoria. dd/mm/aaaa, o fecha de Excel.',
    },
    {
      nombre: 'Dependencia, Dirección, Departamento',
      descripcion:
        'Por nombre (se compara con el catálogo, aunque venga abreviado) o por id del catálogo.',
    },
    { nombre: 'Cargo, Nivel del empleo, CVE. ISSEMYM', descripcion: 'Nivel con formato 00-0.' },
    {
      nombre: 'Nombre, apellidos, R.F.C., HOMCVE, Fecha de inicio, Honorarios',
      descripcion: 'Solo se exigen cuando la CURP es nueva (alta).',
    },
    {
      nombre: 'Obligado',
      descripcion: 'Opcional. 1 = no obligado (motivo «Otro»); vacío = obligado a declarar.',
    },
  ];

  ngOnDestroy(): void {
    clearTimeout(this.temporizadorBusqueda);
    this.suscripcion?.unsubscribe();
  }

  /** Agrega archivos a la lista (sin repetir) y los analiza de inmediato. */
  agregarArchivos(nuevos: File[]): void {
    if (this.importando()) return;
    const repetidos: string[] = [];
    const entradas: ArchivoCarga[] = [];
    for (const archivo of nuevos) {
      const igual = [...this.archivos(), ...entradas].some(
        (a) =>
          a.archivo.name === archivo.name &&
          a.archivo.size === archivo.size &&
          a.archivo.lastModified === archivo.lastModified,
      );
      if (igual) {
        repetidos.push(archivo.name);
        continue;
      }
      entradas.push({
        id: ++this.siguienteId,
        archivo,
        estado: 'analizando',
        vista: null,
        mensaje: null,
        mapeo: {},
        mapeoAplicado: null,
      });
    }
    if (repetidos.length > 0) {
      this.toastService.error(`Ya estaba en la lista: ${repetidos.join(', ')}.`);
    }
    if (entradas.length === 0) return;
    this.resultado.set(null);
    this.archivos.update((l) => [...l, ...entradas]);
    this.analizarConjunto();
  }

  /** Quita un archivo y, con él, sus renglones. */
  quitarArchivo(id: number): void {
    if (this.importando()) return;
    this.archivos.update((l) => l.filter((a) => a.id !== id));
    this.analizarConjunto();
  }

  /** Datos obligatorios que no se encontraron en el archivo. */
  faltantesDe(a: ArchivoCarga): CampoCarga[] {
    const v = a.vista;
    return v ? v.campos.filter((c) => v.faltantes.includes(c.clave)) : [];
  }

  faltaElegir(a: ArchivoCarga): boolean {
    return this.faltantesDe(a).some((c) => a.mapeo[c.clave] == null);
  }

  elegirColumna(id: number, clave: string, evento: Event): void {
    const valor = (evento.target as HTMLSelectElement).value;
    this.actualizar(id, (a) => ({
      ...a,
      mapeo: { ...a.mapeo, [clave]: valor === '' ? null : Number(valor) },
    }));
  }

  /** Vuelve a analizar un archivo con las columnas elegidas para los datos que faltaban. */
  reanalizar(id: number): void {
    const a = this.archivos().find((x) => x.id === id);
    if (!a || a.estado !== 'faltan' || this.importando() || this.faltaElegir(a)) return;
    const mapeo: Record<string, number | null> = {};
    for (const c of this.faltantesDe(a)) mapeo[c.clave] = a.mapeo[c.clave] ?? null;
    this.actualizar(id, (x) => ({ ...x, mapeoAplicado: mapeo }));
    this.analizarConjunto();
  }

  cambiarFiltro(valor: FiltroEstado): void {
    this.filtro.set(valor);
  }

  // Espera a que termine de escribir antes de filtrar.
  alEscribir(evento: Event): void {
    const texto = (evento.target as HTMLInputElement).value;
    clearTimeout(this.temporizadorBusqueda);
    this.temporizadorBusqueda = setTimeout(() => {
      this.temporizadorBusqueda = undefined;
      this.busqueda.set(texto);
    }, ESPERA_BUSQUEDA_MS);
  }

  limpiarBusqueda(): void {
    clearTimeout(this.temporizadorBusqueda);
    this.busqueda.set('');
  }

  alListoGrid(evento: GridReadyEvent<Fila>): void {
    this.api = evento.api;
    this.sincronizarGrid();
  }

  alActualizarFilas(): void {
    this.sincronizarGrid();
  }

  /** Colapsa o expande los renglones de un archivo (la selección no cambia). */
  alternarArchivo(id: number): void {
    this.colapsados.update((c) => {
      const s = new Set(c);
      if (!s.delete(id)) s.add(id);
      return s;
    });
  }

  expandirTodos(): void {
    this.colapsados.set(new Set());
  }

  colapsarTodos(): void {
    this.colapsados.set(new Set(this.archivosListos().map((a) => a.id)));
  }

  /** Al ordenar por una columna se quitan los encabezados de archivo. */
  alCambiarOrden(): void {
    this.ordenado.set(!!this.api?.getColumnState().some((c) => c.sort));
  }

  /** Recibe los renglones marcados en la tabla. */
  protected alSeleccionarEnGrid(evento?: SelectionChangedEvent<Fila>): void {
    if (!this.api || this.sincronizando) return;
    // Solo cuentan los cambios del usuario: los que provoca la propia tabla al actualizar renglones no.
    if (evento && FUENTES_IGNORADAS.has(evento.source)) return;
    const marcados = new Set(this.api.getSelectedRows().map((f) => f.clave));
    // El checkbox del encabezado actúa sobre todos los renglones válidos, incluso los colapsados.
    if (evento?.source.startsWith('uiSelectAll')) {
      const validas = this.filas().filter(pasa);
      const todos = this.datosGrid()
        .filter((f) => !f.grupo && pasa(f))
        .every((f) => marcados.has(f.clave));
      this.excluidos.set(todos ? new Set() : new Set(validas.map((f) => f.clave)));
      return;
    }
    const visibles = this.datosGrid().filter((f) => !f.grupo);
    const claves = new Set(visibles.map((f) => f.clave));
    // Lo desmarcado en renglones que hoy no se ven (filtro, búsqueda o colapsados) se conserva.
    const siguiente = new Set([...this.excluidos()].filter((c) => !claves.has(c)));
    for (const f of visibles) if (pasa(f) && !marcados.has(f.clave)) siguiente.add(f.clave);
    this.excluidos.set(siguiente);
  }

  /** «Importar N seleccionados»: pide confirmación y registra lo marcado en orden de fecha. */
  async importar(): Promise<void> {
    const marcados = this.seleccionados();
    if (marcados.length === 0 || this.ocupado()) return;

    const { altas, movimientos, archivos: nArchivos } = this.porAgregar();
    const salida: { res?: ResultadoCargaVarios } = {};
    this.importando.set(true);
    try {
      const confirmado = await this.confirmacion.confirmar({
        tipo: 'pregunta',
        titulo: `¿Importar ${plural(marcados.length, 'registro', 'registros')}?`,
        mensaje: `Se registrarán ${plural(movimientos, 'movimiento', 'movimientos')} y ${plural(altas, 'alta', 'altas')} de ${plural(nArchivos, 'archivo', 'archivos')}, en orden de fecha.`,
        textoConfirmar: 'Sí, importar',
        textoProcesando: `Importando ${plural(marcados.length, 'registro', 'registros')}…`,
        alConfirmar: async () => {
          salida.res = await firstValueFrom(
            this.cargaRegistrosService.confirmarVarios(
              this.archivos().map((a) => a.archivo),
              this.mapeosAplicados(),
              this.seleccionPorArchivo(marcados),
            ),
          );
        },
      });
      const r = salida.res;
      if (!confirmado || !r) return;
      if (r.insertados > 0) {
        this.toastService.success(
          `Se registraron ${plural(r.insertados, 'registro', 'registros')}.`,
        );
      } else {
        this.toastService.error('No se pudo registrar ningún renglón.');
      }
      this.resultado.set(r);
      this.vaciar();
    } catch (error) {
      const err = error as HttpErrorResponse;
      this.toastService.error(mensajeDeError(err) ?? 'No se pudieron importar los archivos.');
    } finally {
      this.importando.set(false);
    }
  }

  /** Cierra el resultado para cargar otros archivos. */
  nuevaCarga(): void {
    this.resultado.set(null);
  }

  /** Renglones marcados, por posición del archivo en la lista enviada. */
  private seleccionPorArchivo(marcados: Fila[]): SeleccionArchivo[] {
    const lista = this.archivos();
    const salida: SeleccionArchivo[] = [];
    lista.forEach((a, indice) => {
      const renglones = marcados.filter((f) => f.archivoId === a.id).map((f) => f.renglon);
      if (renglones.length > 0) salida.push({ archivo: indice, renglones });
    });
    return salida;
  }

  /** Columnas elegidas a mano, por posición del archivo. */
  private mapeosAplicados(): Record<number, Record<string, number | null>> {
    const salida: Record<number, Record<string, number | null>> = {};
    this.archivos().forEach((a, indice) => {
      if (a.mapeoAplicado) salida[indice] = a.mapeoAplicado;
    });
    return salida;
  }

  private vaciar(): void {
    this.suscripcion?.unsubscribe();
    this.suscripcion = null;
    this.archivos.set([]);
    this.excluidos.set(new Set());
    this.filtro.set('todos');
    this.busqueda.set('');
  }

  private actualizar(id: number, cambio: (a: ArchivoCarga) => ArchivoCarga): void {
    this.archivos.update((l) => l.map((a) => (a.id === id ? cambio(a) : a)));
  }

  /** Refleja en la tabla los renglones desmarcados (sin disparar el cambio de selección). */
  private sincronizarGrid(): void {
    const api = this.api;
    if (!api || api.isDestroyed()) return;
    const excluidos = this.excluidos();
    this.sincronizando = true;
    try {
      api.forEachNode((nodo) => {
        if (nodo.data && !nodo.data.grupo && pasa(nodo.data)) {
          nodo.setSelected(!excluidos.has(nodo.data.clave), false, 'api');
        }
      });
    } finally {
      this.sincronizando = false;
    }
  }

  /**
   * Analiza todos los archivos juntos (la CURP repetida y el orden de las altas se
   * deciden entre archivos). Se repite al agregar o quitar archivos o al elegir columnas.
   */
  private analizarConjunto(): void {
    this.suscripcion?.unsubscribe();
    this.suscripcion = null;
    const lista = this.archivos();
    if (lista.length === 0) return;
    this.archivos.update((l) => l.map((a) => ({ ...a, estado: 'analizando', mensaje: null })));
    this.suscripcion = this.cargaRegistrosService
      .previsualizarVarios(
        lista.map((a) => a.archivo),
        this.mapeosAplicados(),
      )
      .subscribe({
        next: (r) => {
          this.suscripcion = null;
          const ids = lista.map((a) => a.id);
          this.archivos.update((l) =>
            l.map((a) => {
              const v = r.archivos[ids.indexOf(a.id)];
              if (!v) return a;
              if (v.error) return { ...a, vista: null, estado: 'error', mensaje: v.error };
              // Se preselecciona la columna sugerida para cada dato que falta.
              const mapeo: Record<string, number | null> = { ...a.mapeo };
              for (const c of v.campos) {
                if (v.faltantes.includes(c.clave) && mapeo[c.clave] === undefined) {
                  mapeo[c.clave] = c.sugerencia;
                }
              }
              return { ...a, vista: v, mapeo, mensaje: null, estado: v.listo ? 'listo' : 'faltan' };
            }),
          );
        },
        error: (err: HttpErrorResponse) => {
          this.suscripcion = null;
          const mensaje = mensajeDeError(err) ?? 'No se pudo analizar los archivos.';
          this.archivos.update((l) => l.map((a) => ({ ...a, estado: 'error', mensaje })));
          this.toastService.error(mensaje);
        },
      });
  }

  private definirColumnas(): ColDef<Fila>[] {
    return [
      {
        colId: 'archivo',
        headerName: 'Archivo',
        headerTooltip: 'Archivo y renglón de origen',
        minWidth: 125,
        flex: 2,
        valueGetter: (p) => `${p.data?.archivo ?? ''} ${p.data?.renglon ?? ''}`,
        cellRenderer: CeldaDosNiveles,
        autoHeight: true,
        cellRendererParams: {
          completo: true,
          principal: (f: Fila) => f.archivo,
          secundario: (f: Fila) => `Renglón ${f.renglon}`,
        },
      },
      {
        colId: 'persona',
        headerName: 'Servidor público',
        minWidth: 145,
        flex: 2,
        valueGetter: (p) => `${p.data?.nombre ?? ''} ${p.data?.curp ?? ''}`,
        cellRenderer: CeldaDosNiveles,
        autoHeight: true,
        cellRendererParams: {
          completo: true,
          monoSecundario: true,
          principal: (f: Fila) => f.nombre ?? '—',
          secundario: (f: Fila) => f.curp,
        },
      },
      {
        colId: 'accion',
        headerName: 'Acción',
        cellClass: 'celda-centrada',
        width: 108,
        minWidth: 108,
        valueGetter: (p) => (p.data?.accion === 'alta' ? 'Alta' : 'Movimiento'),
        cellRenderer: EstadoCelda,
        cellRendererParams: {
          estado: (f: Fila): EstadoVisual =>
            f.accion === 'alta'
              ? { texto: 'Alta', tono: 'info' }
              : { texto: 'Movimiento', tono: 'neutro' },
        },
      },
      {
        colId: 'adscripcion',
        headerName: ENCABEZADO_ADSCRIPCION,
        minWidth: 140,
        flex: 3,
        valueGetter: (p) =>
          [p.data?.datos?.dependencia, subAdscripcionDe(p.data as Fila)].filter(Boolean).join(' '),
        cellRenderer: CeldaDosNiveles,
        autoHeight: true,
        cellRendererParams: {
          completo: true,
          principal: (f: Fila) => f.datos?.dependencia ?? '—',
          secundario: subAdscripcionDe,
        },
      },
      {
        colId: 'movimiento',
        headerName: 'Movimiento',
        minWidth: 144,
        flex: 1,
        valueGetter: (p) => p.data?.datos?.tipoMovimiento ?? '',
        cellRenderer: CeldaDosNiveles,
        cellRendererParams: {
          principal: (f: Fila) => f.datos?.tipoMovimiento ?? '—',
          secundario: (f: Fila) => formatearFecha(f.datos?.fechaMovimiento),
        },
      },
      {
        colId: 'estado',
        headerName: 'Estado',
        cellClass: 'celda-centrada',
        width: 115,
        minWidth: 115,
        valueGetter: (p) => (p.data ? estadoDe(p.data).texto : ''),
        cellRenderer: EstadoCelda,
        cellRendererParams: { estado: estadoDe },
      },
      {
        colId: 'detalle',
        headerName: 'Detalle',
        minWidth: 128,
        flex: 4,
        valueGetter: (p) => (p.data ? detallesDe(p.data).join(' ') : ''),
        cellRenderer: CeldaDosNiveles,
        autoHeight: true,
        cellRendererParams: {
          completo: true,
          principal: (f: Fila) => detallesDe(f).join('\n') || '—',
          ayuda: (f: Fila) => detallesDe(f).join('\n'),
        },
      },
    ];
  }
}
