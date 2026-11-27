import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { FilaAclaracion, ReportesService } from '../../../core/services/reportes.service';
import { ServidoresService } from '../../../core/services/servidores.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  ReportesAclaraciones,
  SIN_REGISTRO,
  direccionAclaracion,
  nombreAclaracion,
} from './aclaraciones';

const fila = (id: number, extra: Partial<FilaAclaracion> = {}): FilaAclaracion => ({
  id,
  servidorId: id * 10,
  nombre: 'Ana',
  primerApellido: 'Ruiz',
  segundoApellido: 'Gómez',
  curp: 'RUGA800101MMCXXX01',
  cargo: 'Jefa',
  dependencia: 'Dep',
  direccion: 'Dir',
  tipoMovimiento: 'INGRESO',
  ...extra,
});

describe('ReportesAclaraciones', () => {
  const servicio = { aclaraciones: vi.fn() };
  const servidores = { pdfDeclaracion: vi.fn() };
  const toast = { success: vi.fn(), error: vi.fn(), errorHttp: vi.fn() };

  const crear = (): any => {
    TestBed.overrideComponent(ReportesAclaraciones, { set: { template: '', imports: [] } });
    return TestBed.createComponent(ReportesAclaraciones).componentInstance;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    servicio.aclaraciones.mockReturnValue(of([]));
    TestBed.configureTestingModule({
      providers: [
        { provide: ReportesService, useValue: servicio },
        { provide: ServidoresService, useValue: servidores },
        { provide: ToastService, useValue: toast },
      ],
    });
  });

  it('carga las aclaraciones al abrir', () => {
    servicio.aclaraciones.mockReturnValue(of([fila(1), fila(2)]));
    const c = crear();
    expect(servicio.aclaraciones).toHaveBeenCalledTimes(1);
    expect(c.filas().length).toBe(2);
    expect(c.yaCargo()).toBe(true);
    expect(c.cargando()).toBe(false);
  });

  it('si falla muestra el error del servidor y permite reintentar', () => {
    const error = { status: 500 };
    servicio.aclaraciones.mockReturnValue(throwError(() => error));
    const c = crear();
    expect(c.conError()).toBe(true);
    expect(toast.errorHttp).toHaveBeenCalledWith(error, expect.any(String));
    servicio.aclaraciones.mockReturnValue(of([fila(1)]));
    c.cargar();
    expect(c.conError()).toBe(false);
    expect(c.filas().length).toBe(1);
  });

  it('las columnas son las del sistema anterior, en orden', () => {
    const c = crear();
    expect(c.columnas.map((x: { headerName: string }) => x.headerName)).toEqual([
      'NOMBRE',
      'CARGO',
      'CURP',
      'DEPENDENCIA',
      'DIRECCIÓN',
      'TIPO DE MOVIMIENTO',
      'PDF',
    ]);
  });

  it('nombre en mayúsculas y SIN REGISTRO cuando no hay dirección', () => {
    expect(nombreAclaracion(fila(1, { segundoApellido: null }))).toBe('ANA RUIZ');
    expect(direccionAclaracion(fila(1, { direccion: null }))).toBe(SIN_REGISTRO);
    expect(direccionAclaracion(fila(1))).toBe('DIR');
  });

  it('pagina de 10 en 10 y busca por palabras sin importar acentos', () => {
    servicio.aclaraciones.mockReturnValue(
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
    c.alEscribir({ target: { value: 'n07 gomez' } } as unknown as Event);
    expect(c.total()).toBe(1);
    expect(c.pagina()).toBe(0);
  });

  it('busca también por SIN REGISTRO y arranca ordenado por nombre', () => {
    servicio.aclaraciones.mockReturnValue(
      of([fila(1, { nombre: 'Beto' }), fila(2, { nombre: 'Ana', direccion: null })]),
    );
    const c = crear();
    expect(c.filtradas().map((f: FilaAclaracion) => f.id)).toEqual([2, 1]);
    c.alEscribir({ target: { value: 'sin registro' } } as unknown as Event);
    expect(c.filtradas().map((f: FilaAclaracion) => f.id)).toEqual([2]);
    c.alEscribir({ target: { value: '' } } as unknown as Event);
    c.orden.set({ clave: 'nombre', direccion: 'desc' });
    expect(c.filtradas().map((f: FilaAclaracion) => f.id)).toEqual([1, 2]);
  });

  it('Ver PDF abre la declaración pública del servidor en otra pestaña', () => {
    URL.createObjectURL = vi.fn(() => 'blob:pdf');
    const abrir = vi.spyOn(window, 'open').mockReturnValue(null);
    const blob = new Blob(['x']);
    servidores.pdfDeclaracion.mockReturnValue(of(blob));
    const c = crear();
    c.verPdf(fila(3));
    expect(servidores.pdfDeclaracion).toHaveBeenCalledWith(30, 3, false);
    expect(URL.createObjectURL).toHaveBeenCalledWith(blob);
    expect(abrir).toHaveBeenCalledWith('blob:pdf', '_blank');
    expect(c.generando()).toBeNull();
  });

  it('si el PDF falla avisa y libera el botón', () => {
    const error = { status: 500 };
    servidores.pdfDeclaracion.mockReturnValue(throwError(() => error));
    const c = crear();
    c.verPdf(fila(3));
    expect(toast.errorHttp).toHaveBeenCalledWith(error, expect.any(String));
    expect(c.generando()).toBeNull();
  });
});
