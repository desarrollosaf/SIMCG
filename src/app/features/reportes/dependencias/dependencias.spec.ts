import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { CatalogosService } from '../../../core/services/catalogos.service';
import { ReporteDependencias, ReportesService } from '../../../core/services/reportes.service';
import { ToastService } from '../../../core/services/toast.service';
import { MENSAJE_TODAS_Y_TODOS, ReportesDependencias } from './dependencias';

const resultado = (): ReporteDependencias => ({
  filas: [
    {
      dependenciaId: 4,
      dependencia: 'SALUD',
      tipoMovimientoId: 3,
      movimiento: 'MODIFICACION',
      total: 5,
      fechaInicio: '2026-01-01',
      fechaFin: '2026-06-30',
      enviado: 3,
      sinEnvio: 2,
    },
  ],
  total: 5,
  totalEnviados: 3,
  totalSinEnvio: 2,
});

describe('ReportesDependencias', () => {
  const servicio = { dependencias: vi.fn() };
  const catalogos = { dependencias: vi.fn(), tiposMovimiento: vi.fn() };
  const toast = { success: vi.fn(), error: vi.fn(), errorHttp: vi.fn() };

  const crear = (): any => {
    TestBed.overrideComponent(ReportesDependencias, { set: { template: '', imports: [] } });
    return TestBed.createComponent(ReportesDependencias).componentInstance;
  };

  const llenar = (c: any, extra: Record<string, string> = {}) => {
    c.dependencia.set(extra['dependencia'] ?? '4');
    c.fechaInicio.set(extra['fechaInicio'] ?? '2026-01-01');
    c.fechaFin.set(extra['fechaFin'] ?? '2026-06-30');
    c.movimiento.set(extra['movimiento'] ?? '3');
  };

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

  it('carga los catálogos y no consulta el reporte al abrir', () => {
    const c = crear();
    expect(c.dependencias()).toEqual([{ id: 4, nombre: 'Dep' }]);
    expect(c.tiposMovimiento()).toEqual([{ id: 3, valor: 'MODIFICACION' }]);
    expect(servicio.dependencias).not.toHaveBeenCalled();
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
    expect(servicio.dependencias).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith('Favor de llenar todos los campos');
  });

  it('todas las dependencias con todos los movimientos no consulta y muestra el aviso del viejo', () => {
    const c = crear();
    llenar(c, { dependencia: 'TODAS', movimiento: 'TODOS' });
    c.generar();
    expect(servicio.dependencias).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(MENSAJE_TODAS_Y_TODOS);
    expect(MENSAJE_TODAS_Y_TODOS).toBe(
      'Seleccionar tipo de movimiento para todas las dependencias.',
    );
  });

  it('no genera si la fecha de término es anterior a la de inicio', () => {
    const c = crear();
    llenar(c, { fechaFin: '2025-12-31' });
    c.generar();
    expect(servicio.dependencias).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      'La fecha de término no puede ser anterior a la de inicio',
    );
  });

  it('consulta con los filtros y guarda el resultado', () => {
    servicio.dependencias.mockReturnValue(of(resultado()));
    const c = crear();
    llenar(c);
    c.generar();
    expect(servicio.dependencias).toHaveBeenCalledWith({
      dependencia: 4,
      fechaInicio: '2026-01-01',
      fechaFin: '2026-06-30',
      movimiento: 3,
    });
    expect(c.resultado().totalEnviados).toBe(3);
    expect(c.filas().length).toBe(1);
    expect(c.cargando()).toBe(false);
  });

  it('manda los valores explícitos TODAS y TODOS', () => {
    servicio.dependencias.mockReturnValue(of(resultado()));
    const c = crear();
    llenar(c, { dependencia: 'TODAS', movimiento: '1' });
    c.generar();
    expect(servicio.dependencias).toHaveBeenLastCalledWith(
      expect.objectContaining({ dependencia: 'TODAS', movimiento: 1 }),
    );
    llenar(c, { dependencia: '4', movimiento: 'TODOS' });
    c.generar();
    expect(servicio.dependencias).toHaveBeenLastCalledWith(
      expect.objectContaining({ dependencia: 4, movimiento: 'TODOS' }),
    );
  });

  it('muestra el error del servidor si falla y permite reintentar', () => {
    const error = { status: 400 };
    servicio.dependencias.mockReturnValue(throwError(() => error));
    const c = crear();
    llenar(c);
    c.generar();
    expect(toast.errorHttp).toHaveBeenCalledWith(error, expect.any(String));
    expect(c.conError()).toBe(true);
    expect(c.cargando()).toBe(false);
    servicio.dependencias.mockReturnValue(of(resultado()));
    c.generar();
    expect(c.conError()).toBe(false);
    expect(c.resultado()).not.toBeNull();
  });

  it('las columnas van en el orden del sistema anterior', () => {
    const c = crear();
    expect(c.columnas.map((col: { headerName: string }) => col.headerName)).toEqual([
      'DEPENDENCIA',
      'TOTAL SP',
      'FECHA INICIO',
      'FECHA FIN',
      'ENVIADO',
      'SIN ENVÍO',
      'MOVIMIENTO',
    ]);
    const fila = resultado().filas[0];
    const enviado = c.columnas[4].cellRendererParams.estatus(fila);
    const sinEnvio = c.columnas[5].cellRendererParams.estatus(fila);
    expect(enviado).toEqual({ texto: '3', tono: 'ok' });
    expect(sinEnvio).toEqual({ texto: '2', tono: 'error' });
  });
});
