import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { FilaAclaracion, DeclaracionesService } from '../../../core/services/declaraciones.service';
import { ServidoresService } from '../../../core/services/servidores.service';
import { ToastService } from '../../../core/services/toast.service';
import {
  ReportesAclaraciones,
  SIN_REGISTRO,
  adscripcionAclaracion,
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
  departamento: 'Depto de Nómina',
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
        { provide: DeclaracionesService, useValue: servicio },
        { provide: ServidoresService, useValue: servidores },
        { provide: ToastService, useValue: toast },
      ],
    });
  });

  it('muestra el botón Ayuda y al abrirlo explica la página', () => {
    const fixture = TestBed.createComponent(ReportesAclaraciones);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const boton = el.querySelector('.ayuda__boton') as HTMLButtonElement;
    expect(boton.textContent).toContain('Ayuda');
    boton.click();
    fixture.detectChanges();
    expect(el.querySelector('.ayuda__titulo')?.textContent).toContain('Ayuda: aclaraciones');
    expect(el.querySelector('.ayuda__panel ol li')).not.toBeNull();
    expect(el.querySelector('.ayuda__panel')?.textContent).toContain(
      'Listado de las declaraciones en las que el servidor público envió una aclaración.',
    );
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

  it('las columnas siguen la estructura del padrón', () => {
    const c = crear();
    expect(c.columnas.map((x: { headerName: string }) => x.headerName)).toEqual([
      'Servidor público',
      'Dependencia / dirección',
      'Tipo de movimiento',
      'Aclaración (PDF)',
    ]);
  });

  it('nombre en mayúsculas y SIN REGISTRO cuando no hay dirección', () => {
    expect(nombreAclaracion(fila(1, { segundoApellido: null }))).toBe('ANA RUIZ');
    expect(direccionAclaracion(fila(1, { direccion: null }))).toBe(SIN_REGISTRO);
    expect(direccionAclaracion(fila(1))).toBe('DIR');
  });

  it('debajo de la dependencia va dirección · departamento y, en otra línea, el cargo', () => {
    expect(adscripcionAclaracion(fila(1))).toBe('DIR · DEPTO DE NÓMINA\nJEFA');
    expect(adscripcionAclaracion(fila(1, { direccion: null, departamento: null }))).toBe(
      'SIN REGISTRO\nJEFA',
    );
  });

  it('busca por departamento sin importar acentos ni mayúsculas', () => {
    servicio.aclaraciones.mockReturnValue(of([fila(1), fila(2, { departamento: 'Archivo' })]));
    const c = crear();
    vi.useFakeTimers();
    c.tabla.alEscribir({ target: { value: 'NOMINA' } } as unknown as Event);
    vi.advanceTimersByTime(300);
    vi.useRealTimers();
    expect(c.tabla.filtradas().map((f: FilaAclaracion) => f.id)).toEqual([1]);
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
    expect(c.tabla.total()).toBe(25);
    expect(c.tabla.filasPagina().length).toBe(10);
    c.tabla.pagina.set(2);
    expect(c.tabla.filasPagina().length).toBe(5);
    vi.useFakeTimers();
    c.tabla.alEscribir({ target: { value: 'n07 gomez' } } as unknown as Event);
    vi.advanceTimersByTime(300);
    vi.useRealTimers();
    expect(c.tabla.total()).toBe(1);
    expect(c.tabla.pagina()).toBe(0);
  });

  it('busca también por SIN REGISTRO y arranca ordenado por nombre', () => {
    servicio.aclaraciones.mockReturnValue(
      of([fila(1, { nombre: 'Beto' }), fila(2, { nombre: 'Ana', direccion: null })]),
    );
    const c = crear();
    expect(c.tabla.filtradas().map((f: FilaAclaracion) => f.id)).toEqual([2, 1]);
    vi.useFakeTimers();
    c.tabla.alEscribir({ target: { value: 'sin registro' } } as unknown as Event);
    vi.advanceTimersByTime(300);
    vi.useRealTimers();
    expect(c.tabla.filtradas().map((f: FilaAclaracion) => f.id)).toEqual([2]);
    vi.useFakeTimers();
    c.tabla.alEscribir({ target: { value: '' } } as unknown as Event);
    vi.advanceTimersByTime(300);
    vi.useRealTimers();
    c.tabla.orden.set({ clave: 'nombre', direccion: 'desc' });
    expect(c.tabla.filtradas().map((f: FilaAclaracion) => f.id)).toEqual([1, 2]);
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
