import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ActaCierre, LibrosCierreService } from '../../../core/services/libros-cierre.service';
import { ConfirmacionService } from '../../../shared/confirmacion/confirmacion.service';
import { ToastService } from '../../../core/services/toast.service';
import { AuthService } from '../../../core/services/auth.service';
import { ServidoresService } from '../../../core/services/servidores.service';
import { LibrosCierre } from './libros-cierre';
import {
  SIN_REGISTRO,
  columnasLibros,
  estadoPdfLibro,
  nombreDeclaracion,
} from './columnas-libros-cierre';

const resumenTipo = (total: number) => ({ total, fiscal: 1, aclaraciones: 2 });
const acta = (tipo: 'inicial' | 'modificacion' | 'conclusion', tieneActa = false): ActaCierre => ({
  tipo,
  tipoMovimientoId: 1,
  id: tieneActa ? 5 : null,
  anio: 2025,
  tieneActa,
  nombreActa: tieneActa ? 'a.pdf' : null,
  tieneSoporte: false,
  actualizado: null,
});

describe('LibrosCierre', () => {
  const servicio = {
    anios: vi.fn(),
    resumen: vi.fn(),
    declaraciones: vi.fn(),
    actas: vi.fn(),
    guardarActa: vi.fn(),
    descargarArchivo: vi.fn(),
  };
  const toast = { success: vi.fn(), error: vi.fn() };
  const confirmacion = { confirmar: vi.fn() };
  const servidores = { pdfDeclaracion: vi.fn() };
  const auth = { currentUser: () => ({ roles: ['Administrador'] }) };

  const configurar = () =>
    TestBed.configureTestingModule({
      providers: [
        { provide: LibrosCierreService, useValue: servicio },
        { provide: ToastService, useValue: toast },
        { provide: ConfirmacionService, useValue: confirmacion },
        { provide: ServidoresService, useValue: servidores },
        { provide: AuthService, useValue: auth },
      ],
    });

  const crear = (): any => {
    TestBed.overrideComponent(LibrosCierre, { set: { template: '', imports: [] } });
    return TestBed.createComponent(LibrosCierre).componentInstance;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    confirmacion.confirmar.mockResolvedValue(true);
    servicio.anios.mockReturnValue(of([2026, 2025, 2024]));
    servicio.resumen.mockReturnValue(
      of({
        anio: 2026,
        inicial: resumenTipo(5),
        modificacion: resumenTipo(6),
        conclusion: resumenTipo(7),
      }),
    );
    servicio.declaraciones.mockReturnValue(of({ total: 1, filas: [] }));
    servicio.actas.mockReturnValue(of([acta('inicial', true), acta('modificacion')]));
    servicio.guardarActa.mockReturnValue(of(acta('modificacion', true)));
    configurar();
  });

  afterEach(() => vi.useRealTimers());

  it('muestra solo el año en curso del calendario', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2025, 5, 1));
    const c = crear();
    expect(c.anio()).toBe(2025);
    expect(servicio.resumen).toHaveBeenCalledWith(2025);
  });

  it('el año en curso aparece en el modal aunque no tenga declaraciones', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2030, 5, 1));
    expect(crear().anios()).toEqual([2030, 2026, 2025, 2024]);
  });

  it('sin declaraciones en el año en curso muestra el estado vacío', () => {
    servicio.resumen.mockReturnValue(
      of({
        anio: 2026,
        inicial: resumenTipo(0),
        modificacion: resumenTipo(0),
        conclusion: resumenTipo(0),
      }),
    );
    expect(crear().sinDeclaraciones()).toBe(true);
  });

  it('carga resumen y declaraciones al iniciar', () => {
    const c = crear();
    expect(servicio.resumen).toHaveBeenCalledWith(c.anio());
    expect(servicio.declaraciones).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: 'inicial', inicio: 0, limite: 10 }),
    );
    expect(c.resumenActual().total).toBe(5);
  });

  it('cambiar de pestaña recarga declaraciones desde la primera página', () => {
    const c = crear();
    servicio.declaraciones.mockClear();
    c.seleccionarTipo('conclusion');
    expect(servicio.declaraciones).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: 'conclusion', inicio: 0 }),
    );
    expect(c.resumenActual().total).toBe(7);
  });

  it('cambiar de año en el modal recarga las actas de ese año', () => {
    const c = crear();
    c.abrirPanel();
    expect(c.anioActas()).toBe(c.anio());
    servicio.actas.mockClear();
    c.cambiarAnioActas({ target: { value: '2024' } } as unknown as Event);
    expect(c.anioActas()).toBe(2024);
    expect(servicio.actas).toHaveBeenCalledWith(2024);
  });

  it('la búsqueda espera el debounce', () => {
    vi.useFakeTimers();
    const c = crear();
    servicio.declaraciones.mockClear();
    c.alEscribir({ target: { value: ' ana ' } } as unknown as Event);
    expect(servicio.declaraciones).not.toHaveBeenCalled();
    vi.advanceTimersByTime(400);
    expect(servicio.declaraciones).toHaveBeenCalledWith(expect.objectContaining({ buscar: 'ana' }));
  });

  it('ordenar por fecha manda el orden al servidor y vuelve a la primera página', () => {
    const c = crear();
    c.pagina.set(2);
    servicio.declaraciones.mockClear();
    const api = { getColumnState: () => [{ colId: 'fechaEnvio', sort: 'asc' }] };
    c.alOrdenar({ api });
    expect(c.pagina()).toBe(0);
    expect(servicio.declaraciones).toHaveBeenCalledWith(
      expect.objectContaining({ ordenar: 'fecha', sentido: 'asc' }),
    );
  });

  it('cambiar de página y de tamaño pide al servidor la parte correspondiente', () => {
    const c = crear();
    servicio.declaraciones.mockClear();
    c.irAPagina(3);
    expect(servicio.declaraciones).toHaveBeenLastCalledWith(
      expect.objectContaining({ inicio: 30, limite: 10 }),
    );
    c.cambiarLimite(50);
    expect(servicio.declaraciones).toHaveBeenLastCalledWith(
      expect.objectContaining({ inicio: 0, limite: 50 }),
    );
  });

  it('marca error de carga y permite reintentar', () => {
    servicio.declaraciones.mockReturnValueOnce(throwError(() => new Error('x')));
    const c = crear();
    expect(c.conError()).toBe(true);
    c.reintentar();
    expect(c.conError()).toBe(false);
  });

  it('el PDF usa el servidor y la declaración de la fila, pública o privada', () => {
    servidores.pdfDeclaracion.mockReturnValue(of(new Blob(['%PDF'])));
    const c = crear();
    const fila = { id: 9, servidorId: 5 };
    c.pdfDeclaracion(fila, true).subscribe();
    expect(servidores.pdfDeclaracion).toHaveBeenCalledWith(5, 9, true);
  });

  it('como el sistema anterior, solo ofrece la declaración pública', () => {
    const col = columnasLibros({ puedeVerPdf: () => true, pdf: vi.fn() }).find(
      (c) => c.colId === 'pdf',
    ) as any;
    expect(col.cellRendererParams.soloPublica).toBe(true);
    const c = crear() as any;
    expect(c.accionesTarjeta.map((a: any) => a.etiqueta)).toEqual(['Declaración pública (PDF)']);
  });

  it('sin servidor se muestra SIN REGISTRO y el PDF respeta el permiso', () => {
    expect(nombreDeclaracion({ nombre: null } as never)).toBe(SIN_REGISTRO);
    expect(nombreDeclaracion({ nombre: 'ANA LOPEZ' } as never)).toBe('ANA LOPEZ');
    expect(estadoPdfLibro(true)).toBe('disponible');
    expect(estadoPdfLibro(false)).toBe('sin-permiso');
  });

  it('la columna de adscripción muestra dependencia y debajo dirección · departamento', () => {
    const col = columnasLibros({ puedeVerPdf: () => true, pdf: vi.fn() }).find(
      (c) => c.colId === 'dependencia',
    ) as any;
    const d = { dependencia: 'DEP', direccion: 'DIR', departamento: 'DEPTO' };
    expect(col.headerName).toBe('Dependencia / dirección');
    expect(col.cellRendererParams.principal(d)).toBe('DEP');
    expect(col.cellRendererParams.secundario(d)).toBe('DIR · DEPTO');
    expect(col.cellRendererParams.ayuda(d)).toBe('DEP · DIR · DEPTO');
    expect(col.cellRendererParams.secundario({ ...d, direccion: null })).toBe('DEPTO');
  });

  it('guarda un acta nueva y actualiza la fila', async () => {
    const c = crear();
    c.abrirPanel();
    const archivo = new File(['x'], 'nueva.pdf');
    c.elegirArchivoActa('modificacion', archivo);
    await c.guardarActa(c.actas()[1]);
    expect(servicio.guardarActa).toHaveBeenCalledWith(archivo, c.anioActas(), 'modificacion');
    expect(c.actas()[1].tieneActa).toBe(true);
    expect(c.archivosActa().modificacion).toBeNull();
    expect(toast.success).toHaveBeenCalled();
  });

  it('pide confirmar antes de reemplazar un acta existente y no guarda si se cancela', async () => {
    confirmacion.confirmar.mockResolvedValue(false);
    const c = crear();
    c.abrirPanel();
    c.elegirArchivoActa('inicial', new File(['x'], 'otra.pdf'));
    await c.guardarActa(c.actas()[0]);
    expect(confirmacion.confirmar).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: 'advertencia', detalle: 'otra.pdf' }),
    );
    expect(servicio.guardarActa).not.toHaveBeenCalled();
  });

  it('no guarda sin archivo seleccionado', async () => {
    const c = crear();
    c.abrirPanel();
    await c.guardarActa(c.actas()[1]);
    expect(servicio.guardarActa).not.toHaveBeenCalled();
  });
});
