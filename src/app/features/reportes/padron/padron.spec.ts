import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { FilaReporte, ReportesService } from '../../../core/services/reportes.service';
import { ToastService } from '../../../core/services/toast.service';
import { ReportesPadron } from './padron';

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

describe('ReportesPadron', () => {
  const servicio = { padron: vi.fn() };
  const toast = { success: vi.fn(), error: vi.fn(), errorHttp: vi.fn() };

  const crear = (): any => {
    TestBed.overrideComponent(ReportesPadron, { set: { template: '', imports: [] } });
    return TestBed.createComponent(ReportesPadron).componentInstance;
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
    expect(c.total()).toBe(25);
    expect(c.filasPagina().length).toBe(10);
    c.pagina.set(2);
    expect(c.filasPagina().length).toBe(5);
    c.alEscribir({ target: { value: 'n07 jefa' } } as unknown as Event);
    expect(c.total()).toBe(1);
    expect(c.pagina()).toBe(0);
  });

  it('busca también por estatus y movimiento', () => {
    servicio.padron.mockReturnValue(
      of([
        fila(1, { estatus: 'ENVIO EN TIEMPO', tipoMovimiento: 'MODIFICACION' }),
        fila(2, { estatus: 'EN TIEMPO' }),
      ]),
    );
    const c = crear();
    c.alEscribir({ target: { value: 'envio modificacion' } } as unknown as Event);
    expect(c.filtradas().map((f: FilaReporte) => f.id)).toEqual([1]);
  });

  it('arranca ordenado por nombre y ordena CARGO y DEPENDENCIA por su propio valor', () => {
    servicio.padron.mockReturnValue(
      of([
        fila(1, { nombre: 'Ana', cargo: 'Zeta', dependencia: 'Alfa' }),
        fila(2, { nombre: 'Beto', cargo: 'Alfa', dependencia: 'Zeta' }),
      ]),
    );
    const c = crear();
    expect(c.orden()).toEqual({ clave: 'nombre', direccion: 'asc' });
    expect(c.filtradas().map((f: FilaReporte) => f.id)).toEqual([1, 2]);
    c.orden.set({ clave: 'cargo', direccion: 'asc' });
    expect(c.filtradas().map((f: FilaReporte) => f.id)).toEqual([2, 1]);
    c.orden.set({ clave: 'dependencia', direccion: 'desc' });
    expect(c.filtradas().map((f: FilaReporte) => f.id)).toEqual([2, 1]);
  });

  it('las columnas son las del sistema anterior, en orden y todas ordenables', () => {
    const c = crear();
    expect(c.columnas.map((x: { headerName: string }) => x.headerName)).toEqual([
      'NOMBRE',
      'CURP',
      'CARGO',
      'DEPENDENCIA',
      'T. DE MOVIMIENTO',
      'F. DE MOVIMIENTO',
      'ENVÍO',
      'ESTADO DEL SP',
    ]);
    expect(c.columnas.every((x: { sortable?: boolean }) => x.sortable)).toBe(true);
  });
});
