import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { EstadisticasService } from './estadisticas.service';

describe('EstadisticasService', () => {
  let servicio: EstadisticasService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    servicio = TestBed.inject(EstadisticasService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('consulta las estadísticas por rango de fechas', () => {
    servicio.estadisticas('2025-01-01', '2025-12-31').subscribe();
    const req = http.expectOne((r) => r.url === '/api/estadisticas');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('fecha_inicio')).toBe('2025-01-01');
    expect(req.request.params.get('fecha_fin')).toBe('2025-12-31');
    req.flush({});
  });

  it('descarga el Excel con los filtros como parámetros', () => {
    servicio
      .excel({
        dependencia: 'TODAS',
        fechaInicio: '2026-01-01',
        fechaFin: '2026-06-30',
        tipoMovimientoId: 3,
        enviados: true,
      })
      .subscribe();
    const req = http.expectOne((r) => r.url === '/api/estadisticas/excel');
    expect(req.request.params.get('dependencia')).toBe('TODAS');
    expect(req.request.params.get('fecha_inicio')).toBe('2026-01-01');
    expect(req.request.params.get('fecha_fin')).toBe('2026-06-30');
    expect(req.request.params.get('tipo_movimiento_id')).toBe('3');
    expect(req.request.params.get('enviados')).toBe('1');
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['x']));
  });
});
