import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { FilaReporte } from '../../../core/services/fila-reporte';
import { DeteccionService } from '../../../core/services/deteccion.service';
import { ToastService } from '../../../core/services/toast.service';
import { RangoFechas } from '../../../shared/rango-fechas/rango-fechas';
import { ReportesOmisos } from './omisos';

/** Evita descargas reales: la URL temporal es falsa y el clic del enlace se registra. */
function espiarDescarga() {
  return vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
}

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:prueba');
  URL.revokeObjectURL = vi.fn();
});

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

describe('ReportesOmisos', () => {
  const servicio = { omisos: vi.fn(), excelCorreos: vi.fn() };
  const toast = { success: vi.fn(), error: vi.fn(), errorHttp: vi.fn() };

  const crear = (): any => {
    TestBed.overrideComponent(ReportesOmisos, { set: { template: '', imports: [] } });
    return TestBed.createComponent(ReportesOmisos).componentInstance;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: DeteccionService, useValue: servicio },
        { provide: ToastService, useValue: toast },
      ],
    });
  });

  it('muestra el botón Ayuda y al abrirlo explica la página', () => {
    const fixture = TestBed.createComponent(ReportesOmisos);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const boton = el.querySelector('.ayuda__boton') as HTMLButtonElement;
    expect(boton.textContent).toContain('Ayuda');
    boton.click();
    fixture.detectChanges();
    expect(el.querySelector('.ayuda__titulo')?.textContent).toContain('Ayuda: omisos');
    expect(el.querySelector('.ayuda__panel ol li')).not.toBeNull();
    expect(el.querySelector('.ayuda__panel')?.textContent).toContain(
      'se genera el oficio de remisión de cada uno.',
    );
  });

  it('al aplicar el rango en el selector consulta directo, sin botón Buscar', () => {
    servicio.omisos.mockReturnValue(of([fila(1)]));
    const fixture = TestBed.createComponent(ReportesOmisos);
    fixture.detectChanges();
    const textos = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).map((b) => b.textContent?.trim());
    expect(textos).not.toContain('Buscar');
    const rango = fixture.debugElement.query(By.directive(RangoFechas));
    (rango.componentInstance as RangoFechas).inicio.set('2026-01-01');
    (rango.componentInstance as RangoFechas).fin.set('2026-06-30');
    (rango.componentInstance as RangoFechas).rangoCambiado.emit({
      inicio: '2026-01-01',
      fin: '2026-06-30',
    });
    expect(servicio.omisos).toHaveBeenCalledWith('2026-01-01', '2026-06-30');
  });

  it('no busca sin fechas y avisa con el mensaje del sistema anterior', () => {
    const c = crear();
    c.buscar();
    expect(servicio.omisos).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Favor de llenar los campos de fecha');
  });

  it('busca por rango de fechas y guarda las filas', () => {
    servicio.omisos.mockReturnValue(of([fila(1), fila(2, { estatus: 'ENVIO EXTEMPORANEO' })]));
    const c = crear();
    c.fechaInicio.set('2026-01-01');
    c.fechaFin.set('2026-06-30');
    c.buscar();
    expect(servicio.omisos).toHaveBeenCalledWith('2026-01-01', '2026-06-30');
    expect(c.filas().length).toBe(2);
    expect(c.yaBusco()).toBe(true);
    expect(c.cargando()).toBe(false);
  });

  it('muestra el error del servidor si la consulta falla', () => {
    const error = { status: 500 };
    servicio.omisos.mockReturnValue(throwError(() => error));
    const c = crear();
    c.fechaInicio.set('2026-01-01');
    c.fechaFin.set('2026-06-30');
    c.buscar();
    expect(c.conError()).toBe(true);
    expect(toast.errorHttp).toHaveBeenCalledWith(error, expect.any(String));
  });

  it('sin resultados deja la lista vacía (se muestra «Sin registros»)', () => {
    servicio.omisos.mockReturnValue(of([]));
    const c = crear();
    c.fechaInicio.set('2026-01-01');
    c.fechaFin.set('2026-06-30');
    c.buscar();
    expect(c.yaBusco()).toBe(true);
    expect(c.filas()).toEqual([]);
  });

  it('exporta el Excel de REMISION con las fechas y lo descarga', () => {
    const blob = new Blob(['x']);
    servicio.excelCorreos.mockReturnValue(
      of(
        new HttpResponse({
          body: blob,
          headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename="correo.xlsx"' }),
        }),
      ),
    );
    const descargar = espiarDescarga();
    const c = crear();
    c.fechaInicio.set('2026-01-01');
    c.fechaFin.set('2026-06-30');
    c.exportar();
    expect(servicio.excelCorreos).toHaveBeenCalledWith('REMISION', '2026-01-01', '2026-06-30');
    expect(descargar).toHaveBeenCalledTimes(1);
    expect(descargar.mock.contexts[0]).toBeInstanceOf(HTMLAnchorElement);
    expect((descargar.mock.contexts[0] as HTMLAnchorElement).download).toBe('correo.xlsx');
    expect(c.exportando()).toBe(false);
  });

  it('exportar sin fechas avisa y no consulta', () => {
    const c = crear();
    c.exportar();
    expect(servicio.excelCorreos).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Favor de llenar los campos de fecha');
  });

  it('filtra, ordena y pagina en el navegador', () => {
    servicio.omisos.mockReturnValue(
      of(
        Array.from({ length: 25 }, (_, i) =>
          fila(i + 1, { nombre: `N${String(i).padStart(2, '0')}` }),
        ),
      ),
    );
    const c = crear();
    c.fechaInicio.set('2026-01-01');
    c.fechaFin.set('2026-06-30');
    c.buscar();
    expect(c.tabla.total()).toBe(25);
    expect(c.tabla.filasPagina().length).toBe(10);
    c.tabla.pagina.set(2);
    expect(c.tabla.filasPagina().length).toBe(5);
    vi.useFakeTimers();
    c.tabla.alEscribir({ target: { value: 'N07' } } as unknown as Event);
    vi.advanceTimersByTime(300);
    vi.useRealTimers();
    expect(c.tabla.total()).toBe(1);
    expect(c.tabla.pagina()).toBe(0);
    c.tabla.cambiarLimite(50);
    expect(c.tabla.limite()).toBe(50);
  });

  it('el botón de oficio abre el modal con la fila elegida', () => {
    const c = crear();
    const f = fila(7);
    c.abrirOficio(f);
    expect(c.oficioFila()).toBe(f);
  });

  it('las columnas siguen la estructura del padrón', () => {
    const c = crear();
    expect(c.columnas.map((x: { headerName: string }) => x.headerName)).toEqual([
      'Servidor público',
      'Dependencia / dirección',
      'Tipo y fecha de movimiento',
      'Envío',
      'Estado',
      'Oficio de remisión',
    ]);
  });
});
