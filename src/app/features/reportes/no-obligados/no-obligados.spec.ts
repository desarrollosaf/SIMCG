import { TestBed } from '@angular/core/testing';
import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { CatalogosService } from '../../../core/services/catalogos.service';
import { ReportesService } from '../../../core/services/reportes.service';
import { ToastService } from '../../../core/services/toast.service';
import { ReportesNoObligados } from './no-obligados';

/** Evita descargas reales: la URL temporal es falsa y el clic del enlace se registra. */
function espiarDescarga() {
  return vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
}

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:prueba');
  URL.revokeObjectURL = vi.fn();
});

describe('ReportesNoObligados', () => {
  const servicio = { excelNoObligados: vi.fn() };
  const catalogos = { dependencias: vi.fn(), tiposMovimiento: vi.fn() };
  const toast = { success: vi.fn(), error: vi.fn(), errorHttp: vi.fn() };

  const crear = (): any => {
    TestBed.overrideComponent(ReportesNoObligados, { set: { template: '', imports: [] } });
    return TestBed.createComponent(ReportesNoObligados).componentInstance;
  };

  const llenar = (c: any, extra: Record<string, string> = {}) => {
    c.dependencia.set(extra['dependencia'] ?? '4');
    c.fechaInicio.set(extra['fechaInicio'] ?? '2026-01-01');
    c.fechaFin.set(extra['fechaFin'] ?? '2026-06-30');
    c.tipoMovimiento.set(extra['tipoMovimiento'] ?? '3');
  };

  const respuesta = () =>
    of(
      new HttpResponse({
        body: new Blob(['x']),
        headers: new HttpHeaders({
          'Content-Disposition': 'attachment; filename="no-obligados.xlsx"',
        }),
      }),
    );

  beforeEach(() => {
    vi.clearAllMocks();
    catalogos.dependencias.mockReturnValue(of([{ id: 4, nombre: 'Dep' }]));
    catalogos.tiposMovimiento.mockReturnValue(of([{ id: 3, valor: 'MODIFICACION' }]));
    TestBed.configureTestingModule({
      providers: [
        { provide: ReportesService, useValue: servicio },
        { provide: CatalogosService, useValue: catalogos },
        { provide: ToastService, useValue: toast },
      ],
    });
  });

  it('muestra el botón Ayuda y al abrirlo explica la página', () => {
    const fixture = TestBed.createComponent(ReportesNoObligados);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const boton = el.querySelector('.ayuda__boton') as HTMLButtonElement;
    expect(boton.textContent).toContain('Ayuda');
    boton.click();
    fixture.detectChanges();
    expect(el.querySelector('.ayuda__titulo')?.textContent).toContain('Ayuda: no obligados');
    expect(el.querySelector('.ayuda__panel ol li')).not.toBeNull();
    expect(el.querySelector('.ayuda__panel')?.textContent).toContain(
      'Genera en Excel la lista de servidores públicos marcados como no obligados',
    );
  });

  it('carga los catálogos de dependencias y tipos de movimiento', () => {
    const c = crear();
    expect(c.dependencias()).toEqual([{ id: 4, nombre: 'Dep' }]);
    expect(c.tiposMovimiento()).toEqual([{ id: 3, valor: 'MODIFICACION' }]);
  });

  it('avisa una sola vez si fallan los catálogos', () => {
    const error = { status: 500 };
    catalogos.dependencias.mockReturnValue(throwError(() => error));
    catalogos.tiposMovimiento.mockReturnValue(throwError(() => error));
    crear();
    expect(toast.errorHttp).toHaveBeenCalledTimes(1);
  });

  it('no genera con campos vacíos y avisa', () => {
    const c = crear();
    c.generar();
    expect(servicio.excelNoObligados).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Favor de llenar todos los campos');
  });

  it('genera el Excel con los filtros y lo descarga', () => {
    servicio.excelNoObligados.mockReturnValue(respuesta());
    const descargar = espiarDescarga();
    const c = crear();
    llenar(c);
    c.generar();
    expect(servicio.excelNoObligados).toHaveBeenCalledWith({
      dependencia: 4,
      fechaInicio: '2026-01-01',
      fechaFin: '2026-06-30',
      tipoMovimientoId: 3,
    });
    expect(descargar).toHaveBeenCalledTimes(1);
    expect((descargar.mock.contexts[0] as HTMLAnchorElement).download).toBe('no-obligados.xlsx');
    expect(c.exportando()).toBe(false);
  });

  it('TODAS LAS DEPENDENCIAS manda el valor explícito TODAS', () => {
    servicio.excelNoObligados.mockReturnValue(respuesta());
    espiarDescarga();
    const c = crear();
    llenar(c, { dependencia: 'TODAS' });
    c.generar();
    expect(servicio.excelNoObligados).toHaveBeenCalledWith({
      dependencia: 'TODAS',
      fechaInicio: '2026-01-01',
      fechaFin: '2026-06-30',
      tipoMovimientoId: 3,
    });
  });

  it('muestra el error del servidor si falla la generación', () => {
    const error = { status: 400 };
    servicio.excelNoObligados.mockReturnValue(throwError(() => error));
    const c = crear();
    llenar(c);
    c.generar();
    expect(toast.errorHttp).toHaveBeenCalledWith(error, expect.any(String));
    expect(c.exportando()).toBe(false);
  });
});
