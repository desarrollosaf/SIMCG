import { TestBed } from '@angular/core/testing';
import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { CatalogosService } from '../../../core/services/catalogos.service';
import { ReportesService } from '../../../core/services/reportes.service';
import { ToastService } from '../../../core/services/toast.service';
import { ReportesGeneral } from './general';

/** Evita descargas reales: la URL temporal es falsa y el clic del enlace se registra. */
function espiarDescarga() {
  return vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
}

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:prueba');
  URL.revokeObjectURL = vi.fn();
});

describe('ReportesGeneral', () => {
  const servicio = { excelGeneral: vi.fn() };
  const catalogos = { dependencias: vi.fn(), tiposMovimiento: vi.fn() };
  const toast = { success: vi.fn(), error: vi.fn(), errorHttp: vi.fn() };

  const crear = (): any => {
    TestBed.overrideComponent(ReportesGeneral, { set: { template: '', imports: [] } });
    return TestBed.createComponent(ReportesGeneral).componentInstance;
  };

  const llenar = (c: any, extra: Record<string, string> = {}) => {
    c.dependencia.set(extra['dependencia'] ?? '4');
    c.fechaInicio.set(extra['fechaInicio'] ?? '2026-01-01');
    c.fechaFin.set(extra['fechaFin'] ?? '2026-06-30');
    c.tipoMovimiento.set(extra['tipoMovimiento'] ?? '3');
    c.enviados.set(extra['enviados'] ?? '1');
  };

  const respuesta = () =>
    of(
      new HttpResponse({
        body: new Blob(['x']),
        headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename="general.xlsx"' }),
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
    const fixture = TestBed.createComponent(ReportesGeneral);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const boton = el.querySelector('.ayuda__boton') as HTMLButtonElement;
    expect(boton.textContent).toContain('Ayuda');
    boton.click();
    fixture.detectChanges();
    expect(el.querySelector('.ayuda__titulo')?.textContent).toContain('Ayuda: reporte general');
    expect(el.querySelector('.ayuda__panel ol li')).not.toBeNull();
    expect(el.querySelector('.ayuda__panel')?.textContent).toContain(
      'Genera en Excel las declaraciones de una dependencia',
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
    expect(servicio.excelGeneral).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Favor de llenar todos los campos');
  });

  it('exige elegir enviados o no enviados', () => {
    const c = crear();
    llenar(c, { enviados: '' });
    c.generar();
    expect(servicio.excelGeneral).not.toHaveBeenCalled();
  });

  it('genera el Excel con los filtros y lo descarga', () => {
    servicio.excelGeneral.mockReturnValue(respuesta());
    const descargar = espiarDescarga();
    const c = crear();
    llenar(c, { enviados: '0' });
    c.generar();
    expect(servicio.excelGeneral).toHaveBeenCalledWith({
      dependencia: 4,
      fechaInicio: '2026-01-01',
      fechaFin: '2026-06-30',
      tipoMovimientoId: 3,
      enviados: false,
    });
    expect(descargar).toHaveBeenCalledTimes(1);
    expect((descargar.mock.contexts[0] as HTMLAnchorElement).download).toBe('general.xlsx');
    expect(c.exportando()).toBe(false);
  });

  it('TODAS LAS DEPENDENCIAS manda el valor explícito TODAS', () => {
    servicio.excelGeneral.mockReturnValue(respuesta());
    espiarDescarga();
    const c = crear();
    llenar(c, { dependencia: 'TODAS', enviados: '1' });
    c.generar();
    expect(servicio.excelGeneral).toHaveBeenCalledWith(
      expect.objectContaining({ dependencia: 'TODAS', enviados: true }),
    );
  });

  it('muestra el error del servidor si falla la generación', () => {
    const error = { status: 400 };
    servicio.excelGeneral.mockReturnValue(throwError(() => error));
    const c = crear();
    llenar(c);
    c.generar();
    expect(toast.errorHttp).toHaveBeenCalledWith(error, expect.any(String));
    expect(c.exportando()).toBe(false);
  });
});
