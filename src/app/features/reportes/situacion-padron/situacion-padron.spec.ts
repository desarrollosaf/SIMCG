import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { FilaReporte } from '../../../core/services/fila-reporte';
import { ReportesService } from '../../../core/services/reportes.service';
import { ToastService } from '../../../core/services/toast.service';
import { ReportesSituacionPadron } from './situacion-padron';

const fila = (id: number, extra: Partial<FilaReporte> = {}): FilaReporte => ({
  id,
  servidorId: id * 10,
  nombre: 'Ana',
  primerApellido: 'Ruiz',
  segundoApellido: 'Gómez',
  curp: 'RUGA800101MMCXXX01',
  cargo: 'Jefa',
  dependencia: 'Dep',
  direccion: 'Dir',
  departamento: 'Depto',
  tipoMovimientoId: 1,
  tipoMovimiento: 'INGRESO',
  fechaDeclaracion: '2026-01-15',
  fechaEnvio: null,
  estatus: 'OMISO',
  ...extra,
});

describe('ReportesSituacionPadron', () => {
  const servicio = { padron: vi.fn() };
  const toast = { success: vi.fn(), error: vi.fn(), errorHttp: vi.fn() };

  const crear = (): any => {
    TestBed.overrideComponent(ReportesSituacionPadron, { set: { template: '', imports: [] } });
    return TestBed.createComponent(ReportesSituacionPadron).componentInstance;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    servicio.padron.mockReturnValue(of([]));
    TestBed.configureTestingModule({
      providers: [
        { provide: ReportesService, useValue: servicio },
        { provide: ToastService, useValue: toast },
      ],
    });
  });

  it('carga el padrón al abrir', () => {
    servicio.padron.mockReturnValue(of([fila(1), fila(2)]));
    const c = crear();
    expect(servicio.padron).toHaveBeenCalledTimes(1);
    expect(c.filas().length).toBe(2);
    expect(c.yaCargo()).toBe(true);
    expect(c.cargando()).toBe(false);
  });

  it('si falla muestra el error del servidor y permite reintentar', () => {
    const error = { status: 500 };
    servicio.padron.mockReturnValue(throwError(() => error));
    const c = crear();
    expect(c.conError()).toBe(true);
    expect(toast.errorHttp).toHaveBeenCalledWith(error, expect.any(String));
    servicio.padron.mockReturnValue(of([fila(1)]));
    c.cargar();
    expect(c.conError()).toBe(false);
    expect(c.filas().length).toBe(1);
  });

  it('pagina de 10 en 10 y busca por palabras', () => {
    servicio.padron.mockReturnValue(
      of(
        Array.from({ length: 25 }, (_, i) =>
          fila(i + 1, { nombre: `N${String(i).padStart(2, '0')}` }),
        ),
      ),
    );
    const c = crear();
    expect(c.tabla.total()).toBe(25);
    expect(c.tabla.filasPagina().length).toBe(10);
    c.tabla.pagina.set(2);
    expect(c.tabla.filasPagina().length).toBe(5);
    vi.useFakeTimers();
    c.tabla.alEscribir({ target: { value: 'n07 jefa' } } as unknown as Event);
    vi.advanceTimersByTime(300);
    vi.useRealTimers();
    expect(c.tabla.total()).toBe(1);
    expect(c.tabla.pagina()).toBe(0);
  });

  it('busca también por estatus y movimiento', () => {
    servicio.padron.mockReturnValue(
      of([
        fila(1, { estatus: 'ENVIO EN TIEMPO', tipoMovimiento: 'MODIFICACION' }),
        fila(2, { estatus: 'EN TIEMPO' }),
      ]),
    );
    const c = crear();
    vi.useFakeTimers();
    c.tabla.alEscribir({ target: { value: 'envio modificacion' } } as unknown as Event);
    vi.advanceTimersByTime(300);
    vi.useRealTimers();
    expect(c.tabla.filtradas().map((f: FilaReporte) => f.id)).toEqual([1]);
  });

  it('arranca ordenado por nombre y ordena por estado', () => {
    servicio.padron.mockReturnValue(
      of([
        fila(1, { nombre: 'Ana', estatus: 'OMISO' }),
        fila(2, { nombre: 'Beto', estatus: 'EN TIEMPO' }),
      ]),
    );
    const c = crear();
    expect(c.tabla.orden()).toEqual({ clave: 'nombre', direccion: 'asc' });
    expect(c.tabla.filtradas().map((f: FilaReporte) => f.id)).toEqual([1, 2]);
    c.tabla.orden.set({ clave: 'estatus', direccion: 'asc' });
    expect(c.tabla.filtradas().map((f: FilaReporte) => f.id)).toEqual([2, 1]);
  });

  it('las columnas siguen la estructura del padrón y solo ordenan nombre, envío y estado', () => {
    const c = crear();
    expect(c.columnas.map((x: { headerName: string }) => x.headerName)).toEqual([
      'Servidor público',
      'Dependencia / dirección',
      'Tipo y fecha de movimiento',
      'Envío',
      'Estado',
    ]);
    expect(
      c.columnas
        .filter((x: { sortable?: boolean }) => x.sortable)
        .map((x: { colId: string }) => x.colId),
    ).toEqual(['nombre', 'envio', 'estatus']);
  });
});
