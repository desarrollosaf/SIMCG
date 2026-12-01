import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CargasService } from './cargas.service';

describe('CargasService', () => {
  let servicio: CargasService;
  let http: HttpTestingController;
  const archivo = new File(['a'], 'datos.csv', { type: 'text/csv' });

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    servicio = TestBed.inject(CargasService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('pide el layout de servidores como blob', () => {
    servicio.descargarLayoutServidores().subscribe();
    const req = http.expectOne('/api/cargas/servidores/layout');
    expect(req.request.method).toBe('GET');
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['x']));
  });

  it('previsualiza servidores con el campo archivo', () => {
    servicio.previsualizarServidores(archivo).subscribe();
    const req = http.expectOne('/api/cargas/servidores/previsualizar');
    expect(req.request.method).toBe('POST');
    expect((req.request.body as FormData).get('archivo')).toBeInstanceOf(File);
    expect((req.request.body as FormData).has('mapeo')).toBe(false);
    req.flush({ total: 0, validas: 0, conErrores: 0, filas: [] });
  });

  it('envía el mapeo de columnas como JSON junto con el archivo', () => {
    const opciones = { mapeo: { nombre: 5, segundo_apellido: null } };
    servicio.previsualizarServidores(archivo, opciones).subscribe();
    const prev = http.expectOne('/api/cargas/servidores/previsualizar');
    const cuerpo = prev.request.body as FormData;
    expect(JSON.parse(cuerpo.get('mapeo') as string)).toEqual(opciones.mapeo);
    expect(cuerpo.has('equivalencias')).toBe(false);
    prev.flush({});

    servicio.confirmarServidores(archivo, opciones).subscribe();
    const conf = http.expectOne('/api/cargas/servidores/confirmar');
    expect((conf.request.body as FormData).get('mapeo')).toBe(JSON.stringify(opciones.mapeo));
    conf.flush({});
  });

  it('envía los renglones seleccionados como JSON al confirmar', () => {
    servicio.confirmarServidores(archivo, { renglones: [2, 5] }).subscribe();
    const req = http.expectOne('/api/cargas/servidores/confirmar');
    expect((req.request.body as FormData).get('renglones')).toBe('[2,5]');
    req.flush({ insertados: 2, omitidos: 0 });
  });

  it('confirma servidores con el archivo', () => {
    servicio.confirmarServidores(archivo).subscribe();
    const req = http.expectOne('/api/cargas/servidores/confirmar');
    expect((req.request.body as FormData).get('archivo')).toBeInstanceOf(File);
    req.flush({ insertados: 1, omitidos: 0 });
  });

  it('previsualiza varios archivos con sus mapeos por posición', () => {
    const otro = new File(['b'], 'otro.csv');
    servicio.previsualizarVarios([archivo, otro], { 1: { curp: 3 } }).subscribe();
    const req = http.expectOne('/api/cargas/servidores/previsualizar-varios');
    const cuerpo = req.request.body as FormData;
    expect(cuerpo.getAll('archivos')).toEqual([archivo, otro]);
    expect(JSON.parse(cuerpo.get('mapeos') as string)).toEqual({ 1: { curp: 3 } });
    req.flush({ archivos: [] });
  });

  it('confirma varios archivos con la selección por archivo', () => {
    const seleccion = [{ archivo: 1, renglones: [2, 3] }];
    servicio.confirmarVarios([archivo, archivo], {}, seleccion).subscribe();
    const req = http.expectOne('/api/cargas/servidores/confirmar-varios');
    const cuerpo = req.request.body as FormData;
    expect(cuerpo.has('mapeos')).toBe(false);
    expect(JSON.parse(cuerpo.get('seleccion') as string)).toEqual(seleccion);
    req.flush({ insertados: 2 });
  });

  it('pide el layout de no obligados como blob', () => {
    servicio.descargarLayoutNoObligados().subscribe();
    const req = http.expectOne('/api/cargas/no-obligados/layout');
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['x']));
  });

  it('previsualiza y confirma no obligados con el campo archivo', () => {
    servicio.previsualizarNoObligados(archivo).subscribe();
    const prev = http.expectOne('/api/cargas/no-obligados/previsualizar');
    expect((prev.request.body as FormData).get('archivo')).toBeInstanceOf(File);
    prev.flush({ total: 0, aplicables: 0, omitidos: 0, filas: [] });

    servicio.confirmarNoObligados(archivo).subscribe();
    const conf = http.expectOne('/api/cargas/no-obligados/confirmar');
    expect((conf.request.body as FormData).get('archivo')).toBeInstanceOf(File);
    conf.flush({ actualizados: 0, renglonesAplicados: 0, omitidos: 0 });
  });
});
