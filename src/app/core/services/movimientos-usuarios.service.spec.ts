import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { MovimientosUsuariosService } from './movimientos-usuarios.service';

describe('MovimientosUsuariosService', () => {
  let servicio: MovimientosUsuariosService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    servicio = TestBed.inject(MovimientosUsuariosService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lista con paginación y todos los filtros en el servidor', () => {
    servicio
      .listar({
        inicio: 20,
        limite: 10,
        buscar: 'ana',
        desde: '2026-11-01',
        hasta: '2026-11-30',
        accion: 'accesos',
        usuarioId: 7,
        servidor: 'LOGJ800101',
      })
      .subscribe();

    const req = http.expectOne((r) => r.url === '/api/movimientos-usuarios');
    expect(req.request.params.get('inicio')).toBe('20');
    expect(req.request.params.get('limite')).toBe('10');
    expect(req.request.params.get('buscar')).toBe('ana');
    expect(req.request.params.get('desde')).toBe('2026-11-01');
    expect(req.request.params.get('hasta')).toBe('2026-11-30');
    expect(req.request.params.get('accion')).toBe('accesos');
    expect(req.request.params.get('usuarioId')).toBe('7');
    expect(req.request.params.get('servidor')).toBe('LOGJ800101');
    req.flush({ total: 0, filas: [] });
  });

  it('no manda los filtros vacíos', () => {
    servicio
      .listar({ inicio: 0, limite: 10, buscar: '', accion: '', usuarioId: null, servidor: '' })
      .subscribe();
    const req = http.expectOne((r) => r.url === '/api/movimientos-usuarios');
    expect(req.request.params.keys().sort()).toEqual(['inicio', 'limite']);
    req.flush({ total: 0, filas: [] });
  });

  it('pide los usuarios con movimientos', () => {
    servicio.usuarios().subscribe();
    http.expectOne('/api/movimientos-usuarios/usuarios').flush([]);
  });

  it('el Excel usa los mismos filtros, sin paginación, y pide un blob', () => {
    servicio.excel({ accion: 'altas', servidor: 'ana', desde: '2026-11-01' }).subscribe();
    const req = http.expectOne((r) => r.url === '/api/movimientos-usuarios/excel');
    expect(req.request.responseType).toBe('blob');
    expect(req.request.params.keys().sort()).toEqual(['accion', 'desde', 'servidor']);
    req.flush(new Blob(['x']));
  });

  it('administra el catálogo de lugares', () => {
    servicio.lugares().subscribe();
    http.expectOne('/api/movimientos-usuarios/lugares').flush([]);

    servicio.crearLugar({ nombre: 'SAF', ipORango: '1.1.1.1' }).subscribe();
    const alta = http.expectOne('/api/movimientos-usuarios/lugares');
    expect(alta.request.method).toBe('POST');
    expect(alta.request.body).toEqual({ nombre: 'SAF', ipORango: '1.1.1.1' });
    alta.flush({ id: 1, nombre: 'SAF', ipORango: '1.1.1.1' });

    servicio.actualizarLugar(1, { nombre: 'SAF', ipORango: '1.1.1.0/24' }).subscribe();
    const edicion = http.expectOne('/api/movimientos-usuarios/lugares/1');
    expect(edicion.request.method).toBe('PUT');
    edicion.flush({ id: 1, nombre: 'SAF', ipORango: '1.1.1.0/24' });

    servicio.eliminarLugar(1).subscribe();
    const baja = http.expectOne('/api/movimientos-usuarios/lugares/1');
    expect(baja.request.method).toBe('DELETE');
    baja.flush({ mensaje: 'Lugar eliminado' });
  });
});
