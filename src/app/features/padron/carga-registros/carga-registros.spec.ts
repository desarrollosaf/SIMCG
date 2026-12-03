import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, of, throwError } from 'rxjs';
import {
  CampoCarga,
  CargaRegistrosService,
  FilaPrevisualizacionServidor,
  PrevisualizacionArchivo,
  PrevisualizacionVarios,
} from '../../../core/services/carga-registros.service';
import { ConfirmacionService } from '../../../shared/confirmacion/confirmacion.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  CargaRegistros,
  Fila,
  combinarFilas,
  detallesDe,
  estadoDe,
  motivosNoPasan,
  resumenTexto,
  plural,
  subAdscripcionDe,
  tonoListo,
} from './carga-registros';

const datos = {
  cargo: 'ANALISTA',
  nivelCargo: '25-1',
  dependencia: 'LEGISLATURA',
  direccion: 'DIRECCION DE FINANZAS',
  departamento: 'NOMINA',
  tipoMovimiento: 'Ingreso',
  fechaMovimiento: '2025-01-15',
};

const fila = (sobre: Partial<FilaPrevisualizacionServidor>): FilaPrevisualizacionServidor => ({
  renglon: 2,
  curp: 'A',
  nombre: 'Ana',
  accion: 'alta',
  errores: [],
  avisos: [],
  datos,
  ...sobre,
});

const campo = (clave: string, sugerencia: number | null = null): CampoCarga => ({
  clave,
  etiqueta: clave,
  requerido: true,
  indice: null,
  automatico: false,
  sugerencia,
});

const archivoVista = (
  indice: number,
  nombre: string,
  filas: FilaPrevisualizacionServidor[],
  sobre: Partial<PrevisualizacionArchivo> = {},
): PrevisualizacionArchivo => ({
  indice,
  nombre,
  error: null,
  formato: 'xlsx',
  listo: true,
  faltantes: [],
  columnas: [{ indice: 0, titulo: 'CURP' }],
  campos: [],
  total: filas.length,
  validas: filas.filter((f) => f.errores.length === 0).length,
  conErrores: filas.filter((f) => f.errores.length > 0).length,
  conAvisos: filas.filter((f) => f.errores.length === 0 && f.avisos.length > 0).length,
  altas: 0,
  movimientos: 0,
  filas,
  ...sobre,
});

const varios = (...archivos: PrevisualizacionArchivo[]): PrevisualizacionVarios => ({
  archivos,
  total: 0,
  validas: 0,
  conErrores: 0,
  conAvisos: 0,
  altas: 0,
  movimientos: 0,
});

// Archivo 0: 2 pasan (una con aviso, movimiento) y 1 no pasa.
const filasA = [
  fila({ renglon: 2, curp: 'A' }),
  fila({ renglon: 3, curp: 'B', errores: ['CURP inválida'], datos: null }),
  fila({
    renglon: 4,
    curp: 'C',
    accion: 'movimiento',
    avisos: ['Esta persona también tiene un movimiento en «b.xlsx» renglón 2'],
  }),
];
// Archivo 1: la misma CURP «A» con otro movimiento (el backend ya decidió que pasa).
const filasB = [
  fila({ renglon: 2, curp: 'A', accion: 'movimiento' }),
  fila({ renglon: 3, curp: 'D' }),
];

const resultado = {
  insertados: 4,
  nuevos: 2,
  actualizados: 2,
  conAvisos: 2,
  omitidos: 1,
  fallidos: [] as { archivo: string; renglon: number | null; mensaje: string }[],
};

describe('CargaRegistros', () => {
  const servicio = {
    previsualizarVarios: vi.fn(),
    confirmarVarios: vi.fn(),
  };
  const toast = { success: vi.fn(), error: vi.fn() };
  const confirmacion = { confirmar: vi.fn() };
  const archivoA = new File(['x'], 'a.csv', { lastModified: 1 });
  const archivoB = new File(['yy'], 'b.xlsx', { lastModified: 2 });

  // Las propiedades protegidas se leen vía any: el template está vacío en estas pruebas.
  const crear = (): any => {
    TestBed.overrideComponent(CargaRegistros, { set: { template: '', imports: [] } });
    return TestBed.createComponent(CargaRegistros).componentInstance;
  };

  const cambio = (valor: string) => ({ target: { value: valor } }) as unknown as Event;
  const claves = (filas: { clave: string }[]) => filas.map((f) => f.clave);

  // Responde según los archivos enviados, en su orden.
  const responder = (porNombre: Record<string, (i: number) => PrevisualizacionArchivo>) =>
    servicio.previsualizarVarios.mockImplementation((archivos: File[]) =>
      of(varios(...archivos.map((a, i) => porNombre[a.name](i)))),
    );

  beforeEach(() => {
    vi.clearAllMocks();
    // Como el servicio real: corre alConfirmar y, si no falla, resuelve true.
    confirmacion.confirmar.mockImplementation(
      async (o: { alConfirmar?: () => Promise<unknown> }) => {
        await o.alConfirmar?.();
        return true;
      },
    );
    responder({
      'a.csv': (i) => archivoVista(i, 'a.csv', filasA),
      'b.xlsx': (i) => archivoVista(i, 'b.xlsx', filasB),
      'c.csv': (i) => archivoVista(i, 'c.csv', [fila({ renglon: 2, curp: 'Z' })]),
    });
    servicio.confirmarVarios.mockReturnValue(of(resultado));
    TestBed.configureTestingModule({
      providers: [
        { provide: CargaRegistrosService, useValue: servicio },
        { provide: ToastService, useValue: toast },
        { provide: ConfirmacionService, useValue: confirmacion },
      ],
    });
  });

  it('al agregar un archivo lo analiza solo, sin columnas elegidas', () => {
    const c = crear();
    c.agregarArchivos([archivoA]);
    expect(servicio.previsualizarVarios).toHaveBeenCalledWith([archivoA], {});
    expect(c.archivos()[0].estado).toBe('listo');
    expect(c.analizando()).toBe(false);
    expect(c.resumenes().get(1)).toMatchObject({ total: 3, pasan: 2, noPasan: 1, conAvisos: 1 });
  });

  it('combina los renglones de varios archivos indicando el archivo de origen', () => {
    const c = crear();
    c.agregarArchivos([archivoA, archivoB]);
    expect(servicio.previsualizarVarios).toHaveBeenCalledWith([archivoA, archivoB], {});
    expect(c.filas().map((f: Fila) => `${f.archivo}#${f.renglon}`)).toEqual([
      'a.csv#2',
      'a.csv#3',
      'a.csv#4',
      'b.xlsx#2',
      'b.xlsx#3',
    ]);
  });

  it('agregar otro archivo vuelve a analizar todo el conjunto', () => {
    const c = crear();
    c.agregarArchivos([archivoA]);
    c.agregarArchivos([archivoB]);
    expect(servicio.previsualizarVarios).toHaveBeenLastCalledWith([archivoA, archivoB], {});
    expect(c.archivos().length).toBe(2);
  });

  it('no repite un archivo que ya está en la lista', () => {
    const c = crear();
    c.agregarArchivos([archivoA]);
    c.agregarArchivos([archivoA]);
    expect(c.archivos().length).toBe(1);
    expect(toast.error).toHaveBeenCalledWith('Ya estaba en la lista: a.csv.');
  });

  it('no decide por su cuenta la CURP repetida: respeta lo que dice el backend', () => {
    const c = crear();
    c.agregarArchivos([archivoA, archivoB]);
    // La CURP «A» está en los dos archivos y ambos pasan.
    expect(c.filas().filter((f: Fila) => f.curp === 'A' && f.errores.length === 0).length).toBe(2);
  });

  it('quitar un archivo descarta sus renglones y vuelve a analizar los demás', () => {
    const c = crear();
    c.agregarArchivos([archivoA, archivoB]);
    c.quitarArchivo(1);
    expect(servicio.previsualizarVarios).toHaveBeenLastCalledWith([archivoB], {});
    expect(c.filas().every((f: Fila) => f.archivo === 'b.xlsx')).toBe(true);
    c.quitarArchivo(2);
    expect(c.archivos()).toEqual([]);
    expect(c.filas()).toEqual([]);
  });

  it('marca por defecto solo los renglones que pasan y cuenta altas y movimientos', () => {
    const c = crear();
    c.agregarArchivos([archivoA]);
    expect(c.seleccionados().map((f: Fila) => f.renglon)).toEqual([2, 4]);
    expect(c.porAgregar()).toEqual({ altas: 1, movimientos: 1, archivos: 1 });
  });

  it('desmarcar a alguien baja el conteo y se conserva al agregar otro archivo', () => {
    const c = crear();
    c.agregarArchivos([archivoA]);
    c.excluidos.set(new Set(['1-2']));
    expect(c.seleccionados().map((f: Fila) => f.renglon)).toEqual([4]);
    c.agregarArchivos([archivoB]);
    expect(claves(c.seleccionados())).toEqual(['1-4', '2-2', '2-3']);
  });

  it('los cambios de selección provocados por la tabla no desmarcan renglones', () => {
    const c = crear();
    c.agregarArchivos([archivoA, archivoB]);
    c.api = { getSelectedRows: () => [] };
    c.alSeleccionarEnGrid({ source: 'rowDataChanged' });
    c.alSeleccionarEnGrid({ source: 'api' });
    expect(c.excluidos().size).toBe(0);
    // Un clic del usuario sí desmarca, y agregar otro archivo conserva esa decisión.
    c.api = {
      getSelectedRows: () =>
        c.filas().filter((f: Fila) => f.clave !== '1-2' && f.errores.length === 0),
    };
    c.alSeleccionarEnGrid({ source: 'checkboxSelected' });
    expect([...c.excluidos()]).toEqual(['1-2']);
    c.agregarArchivos([new File(['z'], 'c.csv', { lastModified: 9 })]);
    expect(c.excluidos().has('1-2')).toBe(true);
    expect(c.seleccionados().length).toBe(4);
  });

  it('el filtro de estado deja solo los renglones con avisos o los que no pasan', () => {
    const c = crear();
    c.agregarArchivos([archivoA]);
    expect(c.filasVisibles().length).toBe(3);
    c.cambiarFiltro('avisos');
    expect(c.filasVisibles().map((f: Fila) => f.renglon)).toEqual([4]);
    c.cambiarFiltro('no_pasan');
    expect(c.filasVisibles().map((f: Fila) => f.renglon)).toEqual([3]);
  });

  it('si faltan columnas en un archivo, los demás siguen y se reanaliza con las elegidas', () => {
    responder({
      'a.csv': (i) => archivoVista(i, 'a.csv', filasA),
      'b.xlsx': (i) =>
        archivoVista(i, 'b.xlsx', [], {
          listo: false,
          faltantes: ['curp', 'tipo_movimiento'],
          campos: [campo('curp', 3), campo('tipo_movimiento')],
        }),
    });
    const c = crear();
    c.agregarArchivos([archivoA, archivoB]);
    const [a, b] = c.archivos();
    expect(a.estado).toBe('listo');
    expect(b.estado).toBe('faltan');
    expect(c.filas().length).toBe(3);
    expect(c.faltantesDe(b).length).toBe(2);
    expect(b.mapeo).toEqual({ curp: 3, tipo_movimiento: null });
    expect(c.faltaElegir(b)).toBe(true);

    c.reanalizar(b.id);
    expect(servicio.previsualizarVarios).toHaveBeenCalledTimes(1);

    c.elegirColumna(b.id, 'tipo_movimiento', cambio('5'));
    expect(c.faltaElegir(c.archivos()[1])).toBe(false);
    responder({
      'a.csv': (i) => archivoVista(i, 'a.csv', filasA),
      'b.xlsx': (i) => archivoVista(i, 'b.xlsx', filasB),
    });
    c.reanalizar(b.id);
    expect(servicio.previsualizarVarios).toHaveBeenLastCalledWith([archivoA, archivoB], {
      1: { curp: 3, tipo_movimiento: 5 },
    });
    expect(c.archivos()[1].estado).toBe('listo');
    expect(c.filas().length).toBe(5);
  });

  it('un archivo ilegible queda con error y los demás siguen', () => {
    responder({
      'a.csv': (i) => archivoVista(i, 'a.csv', [], { listo: false, error: 'Archivo vacío' }),
      'b.xlsx': (i) => archivoVista(i, 'b.xlsx', filasB),
    });
    const c = crear();
    c.agregarArchivos([archivoA, archivoB]);
    expect(c.archivos()[0]).toMatchObject({ estado: 'error', mensaje: 'Archivo vacío' });
    expect(c.archivos()[1].estado).toBe('listo');
    expect(c.analizando()).toBe(false);
  });

  it('si falla la petición de análisis avisa con un toast y marca los archivos con error', () => {
    servicio.previsualizarVarios.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 400, error: { message: 'Demasiados archivos' } }),
      ),
    );
    const c = crear();
    c.agregarArchivos([archivoA]);
    expect(toast.error).toHaveBeenCalledWith('Demasiados archivos');
    expect(c.archivos()[0].estado).toBe('error');
    expect(c.analizando()).toBe(false);
  });

  it('un cambio de archivos cancela el análisis anterior que seguía en curso', () => {
    const respuestas: ((v: PrevisualizacionVarios) => void)[] = [];
    servicio.previsualizarVarios.mockImplementation(
      () =>
        new Observable<PrevisualizacionVarios>((o) => {
          respuestas.push((v) => {
            o.next(v);
            o.complete();
          });
        }),
    );
    const c = crear();
    c.agregarArchivos([archivoA]);
    c.agregarArchivos([archivoB]);
    expect(c.analizando()).toBe(true);
    respuestas[1](varios(archivoVista(0, 'a.csv', filasA), archivoVista(1, 'b.xlsx', filasB)));
    expect(c.archivos().map((a: { estado: string }) => a.estado)).toEqual(['listo', 'listo']);
  });

  it('importa en una sola petición con la selección por archivo', async () => {
    const c = crear();
    c.agregarArchivos([archivoA, archivoB]);
    c.excluidos.set(new Set(['1-4']));
    await c.importar();
    expect(confirmacion.confirmar).toHaveBeenCalledWith(
      expect.objectContaining({
        tipo: 'pregunta',
        titulo: '¿Importar 3 registros?',
        textoProcesando: 'Importando 3 registros…',
        mensaje: 'Se registrarán 1 movimiento y 2 altas de 2 archivos, en orden de fecha.',
        alConfirmar: expect.any(Function),
      }),
    );
    expect(servicio.confirmarVarios).toHaveBeenCalledTimes(1);
    expect(servicio.confirmarVarios).toHaveBeenCalledWith([archivoA, archivoB], {}, [
      { archivo: 0, renglones: [2] },
      { archivo: 1, renglones: [2, 3] },
    ]);
    expect(toast.success).toHaveBeenCalledWith('Se registraron 4 registros.');
    expect(c.resultado()).toMatchObject({
      insertados: 4,
      nuevos: 2,
      actualizados: 2,
      conAvisos: 2,
    });
    expect(c.archivos()).toEqual([]);
    expect(c.importando()).toBe(false);
  });

  it('omite de la selección los archivos sin renglones marcados', async () => {
    const c = crear();
    c.agregarArchivos([archivoA, archivoB]);
    c.excluidos.set(new Set(['1-2', '1-4']));
    await c.importar();
    expect(servicio.confirmarVarios.mock.calls[0][2]).toEqual([{ archivo: 1, renglones: [2, 3] }]);
  });

  it('muestra los renglones que fallaron con su archivo', async () => {
    servicio.confirmarVarios.mockReturnValue(
      of({ ...resultado, fallidos: [{ archivo: 'b.xlsx', renglon: 3, mensaje: 'Duplicado' }] }),
    );
    const c = crear();
    c.agregarArchivos([archivoA, archivoB]);
    await c.importar();
    expect(c.resultado().fallidos).toEqual([
      { archivo: 'b.xlsx', renglon: 3, mensaje: 'Duplicado' },
    ]);
    c.nuevaCarga();
    expect(c.resultado()).toBeNull();
  });

  it('si la importación falla conserva los archivos y avisa', async () => {
    servicio.confirmarVarios.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Se cayó' } })),
    );
    const c = crear();
    c.agregarArchivos([archivoA]);
    await c.importar();
    expect(toast.error).toHaveBeenCalledWith('Se cayó');
    expect(c.archivos().length).toBe(1);
    expect(c.importando()).toBe(false);
  });

  it('no importa si el usuario cancela la confirmación', async () => {
    confirmacion.confirmar.mockResolvedValue(false);
    const c = crear();
    c.agregarArchivos([archivoA]);
    await c.importar();
    expect(servicio.confirmarVarios).not.toHaveBeenCalled();
    expect(c.archivos().length).toBe(1);
    expect(c.importando()).toBe(false);
  });

  it('no importa sin seleccionados', async () => {
    const c = crear();
    c.agregarArchivos([archivoA]);
    c.excluidos.set(new Set(['1-2', '1-4']));
    await c.importar();
    expect(confirmacion.confirmar).not.toHaveBeenCalled();
  });

  describe('encabezados de archivo (colapsar y expandir)', () => {
    const forma = (c: any) =>
      c.datosGrid().map((f: Fila) => (f.grupo ? `[${f.archivo}]` : `${f.archivo}#${f.renglon}`));

    it('con varios archivos hay un encabezado por archivo con sus conteos', () => {
      const c = crear();
      c.agregarArchivos([archivoA, archivoB]);
      expect(forma(c)).toEqual([
        '[a.csv]',
        'a.csv#2',
        'a.csv#3',
        'a.csv#4',
        '[b.xlsx]',
        'b.xlsx#2',
        'b.xlsx#3',
      ]);
      expect(c.datosGrid()[0].grupo).toEqual({
        total: 3,
        pasan: 2,
        conAvisos: 1,
        noPasan: 1,
        yaRegistradas: 0,
        colapsado: false,
      });
    });

    it('con un solo archivo no hay encabezados ni botones', () => {
      const c = crear();
      c.agregarArchivos([archivoA]);
      expect(c.variosArchivos()).toBe(false);
      expect(forma(c)).toEqual(['a.csv#2', 'a.csv#3', 'a.csv#4']);
    });

    it('colapsar un archivo oculta sus filas pero no cambia totales ni selección', () => {
      const c = crear();
      c.agregarArchivos([archivoA, archivoB]);
      c.excluidos.set(new Set(['1-4']));
      const antes = claves(c.seleccionados());
      const totales = c.resumenes();
      c.alternarArchivo(1);
      expect(forma(c)).toEqual(['[a.csv]', '[b.xlsx]', 'b.xlsx#2', 'b.xlsx#3']);
      expect(c.datosGrid()[0].grupo.colapsado).toBe(true);
      expect(claves(c.seleccionados())).toEqual(antes);
      expect(c.resumenes()).toEqual(totales);
      c.alternarArchivo(1);
      expect(forma(c).length).toBe(7);
    });

    it('expandir y colapsar todos', () => {
      const c = crear();
      c.agregarArchivos([archivoA, archivoB]);
      c.colapsarTodos();
      expect(forma(c)).toEqual(['[a.csv]', '[b.xlsx]']);
      c.expandirTodos();
      expect(forma(c).length).toBe(7);
    });

    it('los filtros y el buscador (también por nombre de archivo) ocultan archivos sin filas', () => {
      const c = crear();
      c.agregarArchivos([archivoA, archivoB]);
      c.cambiarFiltro('no_pasan');
      expect(forma(c)).toEqual(['[a.csv]', 'a.csv#3']);
      c.cambiarFiltro('todos');
      vi.useFakeTimers();
      c.alEscribir({ target: { value: 'B.XLSX' } } as unknown as Event);
      vi.advanceTimersByTime(300);
      vi.useRealTimers();
      // Coincide el nombre del archivo (y el aviso de a.csv#4 que lo menciona).
      expect(forma(c)).toEqual(['[a.csv]', 'a.csv#4', '[b.xlsx]', 'b.xlsx#2', 'b.xlsx#3']);
      vi.useFakeTimers();
      c.alEscribir({ target: { value: 'zzz' } } as unknown as Event);
      vi.advanceTimersByTime(300);
      vi.useRealTimers();
      expect(forma(c)).toEqual([]);
    });

    it('al ordenar por una columna se quitan los encabezados', () => {
      const c = crear();
      c.agregarArchivos([archivoA, archivoB]);
      c.api = { getColumnState: () => [{ sort: 'asc' }] };
      c.alCambiarOrden();
      expect(forma(c).every((x: string) => !x.startsWith('['))).toBe(true);
      c.api = { getColumnState: () => [{ sort: null }] };
      c.alCambiarOrden();
      expect(forma(c)[0]).toBe('[a.csv]');
    });

    it('el checkbox del encabezado actúa sobre todas las filas válidas, también las colapsadas', () => {
      const c = crear();
      c.agregarArchivos([archivoA, archivoB]);
      c.alternarArchivo(1);
      // Se desmarca todo desde el encabezado de la tabla.
      c.api = { getSelectedRows: () => [] };
      c.alSeleccionarEnGrid({ source: 'uiSelectAll' });
      expect(c.seleccionados()).toEqual([]);
      // Se marca todo otra vez: vuelven también las del archivo colapsado.
      c.api = {
        getSelectedRows: () =>
          c.filasVisibles().filter((f: Fila) => f.errores.length === 0 && f.archivoId === 2),
      };
      c.alSeleccionarEnGrid({ source: 'uiSelectAll' });
      expect(c.seleccionados().length).toBe(4);
    });

    it('las filas combinadas salen agrupadas por archivo y renglón', () => {
      const c = crear();
      c.agregarArchivos([archivoA, archivoB]);
      const ids = combinarFilas(c.archivos()).map((x) => x.archivoId);
      expect(ids).toEqual([1, 1, 1, 2, 2]);
    });
  });

  describe('movimientos ya registrados', () => {
    const registrada = fila({
      renglon: 4,
      curp: 'R',
      accion: 'movimiento',
      errores: ['Este movimiento ya está registrado (Conclusión, 15/09/2026)'],
      yaRegistrado: true,
      datos: { ...datos, tipoMovimiento: 'Conclusión' },
    });
    const conYaRegistrada = () => {
      responder({
        'a.csv': (i) =>
          archivoVista(i, 'a.csv', [fila({ renglon: 2 }), filasA[1], registrada], {
            yaRegistradas: 1,
          }),
      });
      const c = crear();
      c.agregarArchivos([archivoA]);
      return c;
    };

    it('tienen su propio estado y no cuentan como «No pasan»', () => {
      const c = conYaRegistrada();
      expect(estadoDe(registrada)).toEqual({ texto: 'Ya registrado', tono: 'neutro' });
      expect(c.totalPasan()).toBe(1);
      expect(c.resumenes().get(1)).toMatchObject({ pasan: 1, noPasan: 1, yaRegistradas: 1 });
    });

    it('el resumen del archivo es una sola línea y omite las partes en 0', () => {
      const r = (total: number, pasan: number, noPasan: number, yaRegistradas: number) => ({
        total,
        pasan,
        conAvisos: 0,
        noPasan,
        yaRegistradas,
      });
      expect(resumenTexto(r(33, 0, 0, 33))).toBe('33 filas · 33 ya registradas');
      expect(resumenTexto(r(33, 30, 3, 0))).toBe('33 filas · 30 pasan · 3 no pasan');
      expect(resumenTexto(r(35, 30, 3, 2))).toBe(
        '35 filas · 30 pasan · 3 no pasan · 2 ya registradas',
      );
      expect(resumenTexto(r(5, 5, 0, 0))).toBe('5 filas · 5 pasan');
      expect(resumenTexto(r(1, 1, 0, 0))).toBe('1 fila · 1 pasa');
      expect(resumenTexto(r(1, 0, 1, 0))).toBe('1 fila · 1 no pasa');
      expect(resumenTexto(r(1, 0, 0, 1))).toBe('1 fila · 1 ya registrada');
    });

    it('los motivos se agrupan con su cuenta y no incluyen las ya registradas', () => {
      const fs = [
        fila({ errores: ['Falta la fecha'] }),
        fila({ errores: ['CURP no concuerda con el nombre'] }),
        fila({ errores: ['CURP no concuerda con el nombre', 'Falta la fecha'] }),
        registrada,
        fila({}),
      ];
      expect(motivosNoPasan(fs)).toEqual([
        { texto: 'CURP no concuerda con el nombre', cantidad: 2 },
        { texto: 'Falta la fecha', cantidad: 2 },
      ]);
      const c = conYaRegistrada();
      expect(c.motivos().get(1)).toEqual([{ texto: 'CURP inválida', cantidad: 1 }]);
    });

    it('no se pueden seleccionar ni importar', () => {
      const c = conYaRegistrada();
      expect(c.seleccionados().map((f: Fila) => f.renglon)).toEqual([2]);
    });

    it('el filtro «Ya registrados» deja solo esas filas y «No pasan» las excluye', () => {
      const c = conYaRegistrada();
      c.cambiarFiltro('registrados');
      expect(c.filasVisibles().map((f: Fila) => f.renglon)).toEqual([4]);
      c.cambiarFiltro('no_pasan');
      expect(c.filasVisibles().map((f: Fila) => f.renglon)).toEqual([3]);
    });

    it('el color de «Listo» depende de cómo salieron los renglones', () => {
      const r = (pasan: number, noPasan: number, yaRegistradas = 0) => ({
        total: pasan + noPasan + yaRegistradas,
        pasan,
        conAvisos: 0,
        noPasan,
        yaRegistradas,
      });
      expect(tonoListo(r(3, 0))).toBe('ok');
      expect(tonoListo(r(0, 0, 4))).toBe('ok');
      expect(tonoListo(r(2, 1, 1))).toBe('aviso');
      expect(tonoListo(r(0, 2, 1))).toBe('error');
    });

    it('el encabezado del archivo lleva su conteo de ya registrados', () => {
      responder({
        'a.csv': (i) => archivoVista(i, 'a.csv', [fila({ renglon: 2 }), registrada]),
        'b.xlsx': (i) => archivoVista(i, 'b.xlsx', filasB),
      });
      const c = crear();
      c.agregarArchivos([archivoA, archivoB]);
      expect(c.datosGrid()[0].grupo).toMatchObject({ yaRegistradas: 1, noPasan: 0 });
    });

    it('un renglón con errores muestra los datos que se pudieron leer', () => {
      const parcial = fila({
        errores: ['Falta el dato «CURP»'],
        datos: { ...datos, cargo: null, departamento: null, tipoMovimiento: 'Conclusión' },
      });
      expect(subAdscripcionDe(parcial)).toBe('DIRECCION DE FINANZAS');
      expect(parcial.datos?.tipoMovimiento).toBe('Conclusión');
    });
  });

  describe('auxiliares de la tabla', () => {
    it('estado: pasa, pasa con avisos y no pasa', () => {
      expect(estadoDe(fila({}))).toEqual({ texto: 'Pasa', tono: 'ok' });
      expect(estadoDe(fila({ avisos: ['x'] }))).toEqual({
        texto: 'Pasa con avisos',
        tono: 'aviso',
      });
      expect(estadoDe(fila({ errores: ['x'], avisos: ['y'] }))).toEqual({
        texto: 'No pasa',
        tono: 'error',
      });
    });

    it('detalle: errores primero y luego avisos', () => {
      expect(detallesDe(fila({ errores: ['e'], avisos: ['a'] }))).toEqual(['e', 'a']);
    });

    it('adscripción en dos niveles y plurales', () => {
      expect(subAdscripcionDe(fila({}))).toBe('DIRECCION DE FINANZAS · NOMINA');
      expect(subAdscripcionDe(fila({ datos: null }))).toBe('');
      expect(plural(1, 'alta', 'altas')).toBe('1 alta');
      expect(plural(0, 'alta', 'altas')).toBe('0 altas');
    });
  });
});
