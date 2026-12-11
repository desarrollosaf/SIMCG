import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { of, throwError } from 'rxjs';
import { FilaFiscal, DeclaracionesService } from '../../../core/services/declaraciones.service';
import { ToastService } from '../../../core/services/toast.service';
import { ReportesFiscal, SIN_DOCUMENTO, TEXTOS_FISCAL } from './fiscal';

const fila = (id: number, extra: Partial<FilaFiscal> = {}): FilaFiscal => ({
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
  documentoId: id * 100,
  ...extra,
});

describe('ReportesFiscal', () => {
  const servicio = {
    fiscal: vi.fn(),
    excelFiscal: vi.fn(),
    documentoFiscal: vi.fn(),
  };
  const toast = { success: vi.fn(), error: vi.fn(), errorHttp: vi.fn() };

  const crear = (modo: 'fiscal' | 'aclaraciones' = 'fiscal'): any => {
    TestBed.overrideComponent(ReportesFiscal, { set: { template: '', imports: [] } });
    TestBed.overrideProvider(ActivatedRoute, { useValue: { snapshot: { data: { modo } } } });
    return TestBed.createComponent(ReportesFiscal).componentInstance;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    servicio.fiscal.mockReturnValue(of([]));
    TestBed.configureTestingModule({
      providers: [
        { provide: DeclaracionesService, useValue: servicio },
        { provide: ToastService, useValue: toast },
        { provide: ActivatedRoute, useValue: { snapshot: { data: {} } } },
      ],
    });
  });

  it('modo fiscal: título, subtítulo y consulta del reporte fiscal', () => {
    servicio.fiscal.mockReturnValue(of([fila(1), fila(2)]));
    const c = crear('fiscal');
    expect(servicio.fiscal).toHaveBeenCalledWith('fiscal');
    expect(c.textos.titulo).toBe('Reporte de Comprobante Fiscal');
    expect(c.textos.subtitulo).toBe('Declaraciones con documento SAT pendiente de evidencia');
    expect(c.filas().length).toBe(2);
    expect(c.yaCargo()).toBe(true);
  });

  it('modo aclaraciones: textos y consulta propios', () => {
    crear('aclaraciones');
    expect(servicio.fiscal).toHaveBeenCalledWith('aclaraciones');
    expect(TEXTOS_FISCAL.aclaraciones.titulo).toBe('Comprobante Fiscal - Aclaraciones');
    expect(TEXTOS_FISCAL.aclaraciones.subtitulo).toBe(
      'Declaraciones con aclaración de comprobante fiscal',
    );
  });

  it('si falla muestra el error del servidor y permite reintentar', () => {
    const error = { status: 500 };
    servicio.fiscal.mockReturnValue(throwError(() => error));
    const c = crear();
    expect(c.conError()).toBe(true);
    expect(toast.errorHttp).toHaveBeenCalledWith(error, expect.any(String));
    servicio.fiscal.mockReturnValue(of([fila(1)]));
    c.cargar();
    expect(c.conError()).toBe(false);
    expect(c.filas().length).toBe(1);
  });

  it('las columnas siguen la estructura del padrón, con el documento al final', () => {
    const c = crear();
    expect(c.columnas.map((x: { headerName: string }) => x.headerName)).toEqual([
      'Servidor público',
      'Dependencia / dirección',
      'Tipo y fecha de movimiento',
      'Envío',
      'Estado',
      'Documento fiscal',
    ]);
  });

  it('la columna del documento muestra el botón o un guion si no hay documento', () => {
    const c = crear();
    const col = c.columnas[c.columnas.length - 1];
    const con = col.cellRendererSelector({ data: fila(1) });
    expect(con.params.etiqueta).toBe('Ver documento');
    expect(col.cellRendererSelector({ data: fila(1, { documentoId: null }) })).toBeUndefined();
    expect(col.valueGetter()).toBe(SIN_DOCUMENTO);
  });

  it('pagina de 10 en 10 y busca por palabras sin importar acentos', () => {
    servicio.fiscal.mockReturnValue(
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

  it('arranca ordenado por nombre ascendente', () => {
    servicio.fiscal.mockReturnValue(of([fila(1, { nombre: 'Beto' }), fila(2, { nombre: 'Ana' })]));
    const c = crear();
    expect(c.tabla.filtradas().map((f: FilaFiscal) => f.id)).toEqual([2, 1]);
  });

  it('Ver documento abre el PDF en otra pestaña', () => {
    URL.createObjectURL = vi.fn(() => 'blob:pdf');
    const abrir = vi.spyOn(window, 'open').mockReturnValue(null);
    servicio.documentoFiscal.mockReturnValue(of(new Blob(['%PDF'])));
    const c = crear('aclaraciones');
    c.verDocumento(fila(3));
    expect(servicio.documentoFiscal).toHaveBeenCalledWith('aclaraciones', 300);
    expect(abrir).toHaveBeenCalledWith('', '_blank');
    expect(c.abriendo()).toBeNull();
  });

  it('si Declaranet falla muestra el mensaje del servidor y libera el botón', () => {
    const error = { status: 502, error: { message: 'No se pudo consultar el documento.' } };
    servicio.documentoFiscal.mockReturnValue(throwError(() => error));
    const c = crear();
    c.verDocumento(fila(3));
    expect(toast.errorHttp).toHaveBeenCalledWith(error, expect.any(String));
    expect(c.abriendo()).toBeNull();
  });

  it('sin documento no pide nada', () => {
    const c = crear();
    c.verDocumento(fila(3, { documentoId: null }));
    expect(servicio.documentoFiscal).not.toHaveBeenCalled();
  });

  describe('Exportar', () => {
    const respuesta = (cabecera: string | null) => ({
      body: new Blob(['x']),
      headers: { get: () => cabecera },
    });
    let nombres: string[];

    beforeEach(() => {
      URL.createObjectURL = vi.fn(() => 'blob:xlsx');
      URL.revokeObjectURL = vi.fn();
      nombres = [];
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        nombres.push(this.download);
      });
    });

    it('fiscal: archivo de respaldo comprobante-fiscal.xlsx', () => {
      servicio.excelFiscal.mockReturnValue(of(respuesta(null)));
      crear('fiscal').exportar();
      expect(servicio.excelFiscal).toHaveBeenCalledWith('fiscal');
      expect(nombres).toEqual(['comprobante-fiscal.xlsx']);
    });

    it('aclaraciones: archivo de respaldo aclaraciones-fiscal.xlsx', () => {
      servicio.excelFiscal.mockReturnValue(of(respuesta(null)));
      crear('aclaraciones').exportar();
      expect(servicio.excelFiscal).toHaveBeenCalledWith('aclaraciones');
      expect(nombres).toEqual(['aclaraciones-fiscal.xlsx']);
    });

    it('usa el nombre que manda el servidor', () => {
      servicio.excelFiscal.mockReturnValue(of(respuesta('attachment; filename="otro.xlsx"')));
      crear('fiscal').exportar();
      expect(nombres).toEqual(['otro.xlsx']);
    });
  });

  it('si falla la exportación avisa y libera el botón', () => {
    const error = { status: 500 };
    servicio.excelFiscal.mockReturnValue(throwError(() => error));
    const c = crear();
    c.exportar();
    expect(toast.errorHttp).toHaveBeenCalledWith(error, expect.any(String));
    expect(c.exportando()).toBe(false);
  });
});
