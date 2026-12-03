import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ReportesService } from './reportes.service';

describe('ReportesService', () => {
  let servicio: ReportesService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    servicio = TestBed.inject(ReportesService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('descarga el Excel general con los filtros como parámetros', () => {
    servicio
      .excelGeneral({
        dependencia: 'TODAS',
        fechaInicio: '2026-01-01',
        fechaFin: '2026-06-30',
        tipoMovimientoId: 3,
        enviados: false,
      })
      .subscribe();
    const req = http.expectOne((r) => r.url === '/api/reportes/general/excel');
    expect(req.request.params.get('dependencia')).toBe('TODAS');
    expect(req.request.params.get('fecha_inicio')).toBe('2026-01-01');
    expect(req.request.params.get('fecha_fin')).toBe('2026-06-30');
    expect(req.request.params.get('tipo_movimiento_id')).toBe('3');
    expect(req.request.params.get('enviados')).toBe('0');
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['x']));
  });

  it('consulta la situación de dependencias con los filtros como parámetros', () => {
    servicio
      .dependencias({
        dependencia: 'TODAS',
        fechaInicio: '2025-01-01',
        fechaFin: '2025-12-31',
        movimiento: 3,
      })
      .subscribe();
    const req = http.expectOne((r) => r.url === '/api/reportes/situacion-dependencia');
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('dependencia')).toBe('TODAS');
    expect(req.request.params.get('fecha_inicio')).toBe('2025-01-01');
    expect(req.request.params.get('fecha_fin')).toBe('2025-12-31');
    expect(req.request.params.get('movimiento')).toBe('3');
    req.flush({ filas: [], total: 0, totalEnviados: 0, totalSinEnvio: 0 });
  });

  it('descarga el Excel de no obligados sin parámetro de enviados', () => {
    servicio
      .excelNoObligados({
        dependencia: 4,
        fechaInicio: '2026-01-01',
        fechaFin: '2026-06-30',
        tipoMovimientoId: 2,
      })
      .subscribe();
    const req = http.expectOne((r) => r.url === '/api/reportes/no-obligados/excel');
    expect(req.request.params.get('dependencia')).toBe('4');
    expect(req.request.params.get('tipo_movimiento_id')).toBe('2');
    expect(req.request.params.has('enviados')).toBe(false);
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['x']));
  });

  it('consulta la lista de servidores de situación', () => {
    servicio.servidoresSituacion().subscribe();
    const req = http.expectOne('/api/reportes/situacion-servidor/servidores');
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('pide el PDF individual con la documentación soporte en el cuerpo, no en la URL', () => {
    let blob: Blob | undefined;
    servicio.pdfSituacionServidor(7, 'Oficio 1 & más').subscribe((b) => (blob = b));
    const req = http.expectOne('/api/reportes/situacion-servidor/7/pdf');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ observaciones: 'Oficio 1 & más' });
    expect(req.request.url).not.toContain('Oficio');
    expect(req.request.params.keys()).toEqual([]);
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['%PDF']));
    expect(blob).toBeInstanceOf(Blob);
  });

  it('consulta el padrón', () => {
    servicio.padron().subscribe();
    const req = http.expectOne('/api/reportes/situacion-padron');
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });
});
