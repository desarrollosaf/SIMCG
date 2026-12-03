import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DeclaracionesService } from './declaraciones.service';

describe('DeclaracionesService', () => {
  let servicio: DeclaracionesService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    servicio = TestBed.inject(DeclaracionesService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('consulta el reporte de comprobante fiscal y el de aclaraciones', () => {
    servicio.fiscal('fiscal').subscribe();
    http.expectOne('/api/declaraciones/fiscal').flush([]);
    servicio.fiscal('aclaraciones').subscribe();
    http.expectOne('/api/declaraciones/aclaraciones-fiscal').flush([]);
  });

  it('descarga el Excel fiscal de cada modo como blob', () => {
    servicio.excelFiscal('fiscal').subscribe();
    const a = http.expectOne('/api/declaraciones/fiscal/excel');
    expect(a.request.responseType).toBe('blob');
    a.flush(new Blob(['x']));
    servicio.excelFiscal('aclaraciones').subscribe();
    http.expectOne('/api/declaraciones/aclaraciones-fiscal/excel').flush(new Blob(['x']));
  });

  it('pide el documento por la ruta de cada modo', () => {
    servicio.documentoFiscal('fiscal', 5).subscribe();
    const a = http.expectOne('/api/declaraciones/fiscal/documento/5');
    expect(a.request.responseType).toBe('blob');
    a.flush(new Blob(['%PDF']));
    servicio.documentoFiscal('aclaraciones', 30).subscribe();
    http.expectOne('/api/declaraciones/aclaraciones-fiscal/documento/30').flush(new Blob(['%PDF']));
  });

  it('consulta las aclaraciones', () => {
    servicio.aclaraciones().subscribe();
    const req = http.expectOne('/api/declaraciones/aclaraciones');
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });
});
