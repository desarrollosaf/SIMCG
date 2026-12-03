import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../environments/environment';
import { UsuariosService } from './usuarios.service';

describe('UsuariosService', () => {
  let servicio: UsuariosService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    servicio = TestBed.inject(UsuariosService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('pide la ficha del usuario como blob', () => {
    let blob: Blob | undefined;
    servicio.ficha(7).subscribe((b) => (blob = b));

    const req = http.expectOne(`${environment.apiUrl}/usuarios/7/ficha`);
    expect(req.request.method).toBe('GET');
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['%PDF'], { type: 'application/pdf' }));
    expect(blob).toBeInstanceOf(Blob);
  });

  it('busca al candidato por CURP', () => {
    servicio.candidato('AAAA010101HMCAAA01').subscribe();

    const req = http.expectOne((r) => r.url === `${environment.apiUrl}/usuarios/candidato`);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('curp')).toBe('AAAA010101HMCAAA01');
    req.flush({ curp: 'AAAA010101HMCAAA01', estado: 'NO_EXISTE' });
  });

  it('da acceso enviando solo CURP y rol', () => {
    servicio.darAcceso({ curp: 'AAAA010101HMCAAA01', rol: 'Consulta' }).subscribe();

    const req = http.expectOne(`${environment.apiUrl}/usuarios/acceso`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ curp: 'AAAA010101HMCAAA01', rol: 'Consulta' });
    req.flush({});
  });
});
