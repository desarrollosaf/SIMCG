import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { CatalogosService } from '../../core/services/catalogos.service';
import { Estadisticas, EstadisticasService } from '../../core/services/estadisticas.service';
import { ToastService } from '../../core/services/toast.service';
import { RangoFechas } from '../../shared/rango-fechas/rango-fechas';
import { EstadisticasPagina } from './estadisticas';

const datos: Estadisticas = {
  fechaInicio: '2025-01-01',
  fechaFin: '2025-12-31',
  movimientos: [
    { tipoMovimientoId: 1, presentaron: 5, noPresentaron: 1, total: 6 },
    { tipoMovimientoId: 2, presentaron: 0, noPresentaron: 0, total: 0 },
    { tipoMovimientoId: 3, presentaron: 8, noPresentaron: 0, total: 8 },
    { tipoMovimientoId: 4, presentaron: 2, noPresentaron: 2, total: 4 },
  ],
  totalObligados: 18,
  noObligados: { presentaron: 0, noPresentaron: 3, total: 3 },
  oficios: { preventivo: 1, omiso: 4 },
};

describe('EstadisticasPagina', () => {
  const servicio = { estadisticas: vi.fn(), excel: vi.fn() };
  const catalogos = { dependencias: vi.fn(), tiposMovimiento: vi.fn() };
  const toast = { success: vi.fn(), error: vi.fn(), errorHttp: vi.fn() };

  const crear = (): any => {
    TestBed.overrideComponent(EstadisticasPagina, { set: { template: '', imports: [] } });
    return TestBed.createComponent(EstadisticasPagina).componentInstance;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    URL.createObjectURL = vi.fn(() => 'blob:prueba');
    URL.revokeObjectURL = vi.fn();
    catalogos.dependencias.mockReturnValue(of([{ id: 4, nombre: 'Dep' }]));
    catalogos.tiposMovimiento.mockReturnValue(of([{ id: 3, valor: 'MODIFICACION' }]));
    TestBed.configureTestingModule({
      providers: [
        { provide: EstadisticasService, useValue: servicio },
        { provide: CatalogosService, useValue: catalogos },
        { provide: ToastService, useValue: toast },
      ],
    });
  });

  it('muestra el botón Ayuda y al abrirlo explica la página', () => {
    const fixture = TestBed.createComponent(EstadisticasPagina);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const boton = el.querySelector('.ayuda__boton') as HTMLButtonElement;
    expect(boton.textContent).toContain('Ayuda');
    boton.click();
    fixture.detectChanges();
    expect(el.querySelector('.ayuda__titulo')?.textContent).toContain('Ayuda: estadísticas');
    expect(el.querySelector('.ayuda__panel ol li')).not.toBeNull();
    expect(el.querySelector('.ayuda__panel')?.textContent).toContain(
      'Gráficas de servidores públicos por tipo de movimiento',
    );
  });

  it('al aplicar el rango en el selector genera directo, sin botón Generar', () => {
    servicio.estadisticas.mockReturnValue(of(datos));
    const fixture = TestBed.createComponent(EstadisticasPagina);
    fixture.detectChanges();
    const textos = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).map((b) => b.textContent?.trim());
    expect(textos).not.toContain('Generar');
    const rango = fixture.debugElement.query(By.directive(RangoFechas));
    (rango.componentInstance as RangoFechas).inicio.set('2025-01-01');
    (rango.componentInstance as RangoFechas).fin.set('2025-12-31');
    (rango.componentInstance as RangoFechas).rangoCambiado.emit({
      inicio: '2025-01-01',
      fin: '2025-12-31',
    });
    expect(servicio.estadisticas).toHaveBeenCalledWith('2025-01-01', '2025-12-31');
  });

  it('sin fechas avisa «Llenar todos los campos» y no consulta', () => {
    const c = crear();
    c.fechaInicio.set('2025-01-01');
    c.generar();
    expect(toast.error).toHaveBeenCalledWith('Llenar todos los campos');
    expect(servicio.estadisticas).not.toHaveBeenCalled();
  });

  it('genera las gráficas con el rango y arma sus opciones y tablas', () => {
    servicio.estadisticas.mockReturnValue(of(datos));
    const c = crear();
    c.fechaInicio.set('2025-01-01');
    c.fechaFin.set('2025-12-31');
    c.generar();
    expect(servicio.estadisticas).toHaveBeenCalledWith('2025-01-01', '2025-12-31');
    expect(c.datos()).toEqual(datos);
    expect(c.cargando()).toBe(false);
    expect(c.subtituloMovimientos()).toBe(
      'Servidores públicos obligados: 18, servidores públicos no obligados: 3',
    );
    expect(c.tablaMovimientos().filas.length).toBeGreaterThan(0);
    expect(c.tablaOficios().filas).toEqual([['Oficios', 1, 4]]);
    expect(typeof c.opcionesMovimientos()).toBe('function');
  });

  it('si falla la consulta muestra el error y avisa', () => {
    const error = { status: 500 };
    servicio.estadisticas.mockReturnValue(throwError(() => error));
    const c = crear();
    c.fechaInicio.set('2025-01-01');
    c.fechaFin.set('2025-12-31');
    c.generar();
    expect(c.conError()).toBe(true);
    expect(c.datos()).toBeNull();
    expect(toast.errorHttp).toHaveBeenCalledWith(error, 'No se pudieron generar las gráficas.');
  });

  it('el Excel exige dependencia, movimiento y enviados', () => {
    const c = crear();
    c.datos.set(datos);
    c.generarExcel();
    expect(toast.error).toHaveBeenCalledWith('Llenar todos los campos');
    expect(servicio.excel).not.toHaveBeenCalled();
  });

  it('el Excel usa el rango con el que se generaron las gráficas', () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    servicio.excel.mockReturnValue(
      of(
        new HttpResponse({
          body: new Blob(['x']),
          headers: new HttpHeaders({
            'Content-Disposition': 'attachment; filename="general.xlsx"',
          }),
        }),
      ),
    );
    const c = crear();
    c.datos.set(datos);
    c.fechaInicio.set('2020-01-01'); // cambiado después de generar: no debe usarse
    c.dependencia.set('TODAS');
    c.tipoMovimiento.set('3');
    c.enviados.set('0');
    c.generarExcel();
    expect(servicio.excel).toHaveBeenCalledWith({
      dependencia: 'TODAS',
      fechaInicio: '2025-01-01',
      fechaFin: '2025-12-31',
      tipoMovimientoId: 3,
      enviados: false,
    });
    expect(click).toHaveBeenCalled();
    expect(c.exportando()).toBe(false);
  });

  it('avisa una sola vez si fallan los catálogos', () => {
    const error = { status: 500 };
    catalogos.dependencias.mockReturnValue(throwError(() => error));
    catalogos.tiposMovimiento.mockReturnValue(throwError(() => error));
    crear();
    expect(toast.errorHttp).toHaveBeenCalledTimes(1);
  });
});
