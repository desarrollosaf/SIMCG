import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CargaRegistrosService } from './carga-registros.service';

describe('CargaRegistrosService', () => {
  let servicio: CargaRegistrosService;
  let http: HttpTestingController;
  const archivo = new File(['a'], 'datos.csv', { type: 'text/csv' });

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    servicio = TestBed.inject(CargaRegistrosService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('previsualiza varios archivos con sus mapeos por posición', () => {
    const otro = new File(['b'], 'otro.csv');
    servicio.previsualizarVarios([archivo, otro], { 1: { curp: 3 } }).subscribe();
    const req = http.expectOne('/api/carga-registros/servidores/previsualizar-varios');
    const cuerpo = req.request.body as FormData;
    expect(cuerpo.getAll('archivos')).toEqual([archivo, otro]);
    expect(JSON.parse(cuerpo.get('mapeos') as string)).toEqual({ 1: { curp: 3 } });
    req.flush({ archivos: [] });
  });

  it('confirma varios archivos con la selección por archivo', () => {
    const seleccion = [{ archivo: 1, renglones: [2, 3] }];
    servicio.confirmarVarios([archivo, archivo], {}, seleccion).subscribe();
    const req = http.expectOne('/api/carga-registros/servidores/confirmar-varios');
    const cuerpo = req.request.body as FormData;
    expect(cuerpo.has('mapeos')).toBe(false);
    expect(JSON.parse(cuerpo.get('seleccion') as string)).toEqual(seleccion);
    req.flush({ insertados: 2 });
  });
});
