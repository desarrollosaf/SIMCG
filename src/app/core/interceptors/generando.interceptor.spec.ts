import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { GenerandoService } from '../services/generando.service';
import { generandoInterceptor } from './generando.interceptor';

describe('generandoInterceptor', () => {
  let http: HttpClient;
  let pruebas: HttpTestingController;
  let generando: GenerandoService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([generandoInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    pruebas = TestBed.inject(HttpTestingController);
    generando = TestBed.inject(GenerandoService);
  });

  it('avisa hasta que terminan todos los archivos, también si uno falla', () => {
    http.get('/a', { responseType: 'blob' }).subscribe();
    http.get('/b', { responseType: 'blob' }).subscribe({ error: () => undefined });
    expect(generando.activo()).toBe(true);
    pruebas.expectOne('/a').flush(new Blob(['x']));
    expect(generando.activo()).toBe(true);
    pruebas.expectOne('/b').error(new ProgressEvent('error'));
    expect(generando.activo()).toBe(false);
  });

  it('no avisa en consultas normales', () => {
    http.get('/c').subscribe();
    expect(generando.activo()).toBe(false);
    pruebas.expectOne('/c').flush({});
  });
});
