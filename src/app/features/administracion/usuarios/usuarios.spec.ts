import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { Candidato, UsuarioAcceso, UsuariosService } from '../../../core/services/usuarios.service';
import { ConfirmacionService } from '../../../shared/confirmacion/confirmacion.service';
import { Usuarios } from './usuarios';

const usuario: UsuarioAcceso = {
  id: 7,
  nombre: 'ANA LOPEZ',
  curp: 'AAAA010101HMCAAA01',
  dependencia: 'Contraloría',
  direccion: 'Dirección Jurídica',
  departamento: 'Departamento de Enlace',
  email: 'ana@correo.com',
  roles: ['Consulta'],
  verificacion: true,
};

describe('Usuarios', () => {
  const servicio = {
    listar: vi.fn(),
    candidato: vi.fn(),
    darAcceso: vi.fn(),
    baja: vi.fn(),
    ficha: vi.fn(),
  };
  const params$ = new BehaviorSubject(convertToParamMap({}));
  const router = { navigate: vi.fn() };
  const toast = { success: vi.fn(), error: vi.fn(), errorHttp: vi.fn() };
  const confirmacion = { confirmar: vi.fn() };
  const blob = new Blob(['%PDF'], { type: 'application/pdf' });

  const crear = (): any => {
    TestBed.overrideComponent(Usuarios, { set: { template: '', imports: [] } });
    return TestBed.createComponent(Usuarios).componentInstance;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    URL.createObjectURL = vi.fn(() => 'blob:ficha');
    URL.revokeObjectURL = vi.fn();
    servicio.listar.mockReturnValue(of([usuario]));
    params$.next(convertToParamMap({}));
    TestBed.configureTestingModule({
      providers: [
        { provide: UsuariosService, useValue: servicio },
        { provide: ToastService, useValue: toast },
        { provide: ConfirmacionService, useValue: confirmacion },
        { provide: ActivatedRoute, useValue: { queryParamMap: params$ } },
        { provide: Router, useValue: router },
        { provide: AuthService, useValue: { currentUser: () => ({ id: 1 }) } },
      ],
    });
  });

  const candidato = (extra: Partial<Candidato>): Candidato => ({
    curp: 'AAAA010101HMCAAA01',
    estado: 'SIN_ACCESO',
    ...extra,
  });

  it('las acciones de la fila son ver ficha, cambiar rol y dar de baja (esta al final)', () => {
    const c = crear();
    expect(c.acciones.map((a: any) => a.etiqueta)).toEqual([
      'Ver ficha',
      'Cambiar rol',
      'Dar de baja',
    ]);
    expect(c.acciones[2].peligro).toBe(true);
  });

  it('no ofrece cambiar rol ni baja sobre el propio usuario', () => {
    const c = crear();
    const propio = { ...usuario, id: 1 };
    expect(c.acciones[1].visible(propio)).toBe(false);
    expect(c.acciones[2].visible(propio)).toBe(false);
    expect(c.acciones[1].visible(usuario)).toBe(true);
  });

  it('la pestaña sale de la URL y por defecto es Usuarios con acceso', () => {
    const c = crear();
    expect(c.pestana()).toBe('usuarios');
    params$.next(convertToParamMap({ pestana: 'acceso' }));
    expect(c.pestana()).toBe('acceso');
  });

  it('cambiar de pestaña actualiza el query param', () => {
    const c = crear();
    c.seleccionarPestana('acceso');
    expect(router.navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: { pestana: 'acceso' } }),
    );
  });

  it('no busca con una CURP inválida', () => {
    const c = crear();
    c.formBusqueda.controls.curp.setValue('ABC');
    c.buscar();
    expect(servicio.candidato).not.toHaveBeenCalled();
  });

  it('busca por CURP y precarga el rol si ya tiene acceso', () => {
    servicio.candidato.mockReturnValue(of(candidato({ estado: 'CON_ACCESO', rol: 'Registro' })));
    const c = crear();
    c.formBusqueda.controls.curp.setValue('AAAA010101HMCAAA01');

    c.buscar();

    expect(servicio.candidato).toHaveBeenCalledWith('AAAA010101HMCAAA01');
    expect(c.candidato().estado).toBe('CON_ACCESO');
    expect(c.formRol.controls.rol.value).toBe('Registro');
    expect(c.puedeAsignar(c.candidato())).toBe(true);
  });

  it('solo permite asignar rol cuando hay cuenta, está activo y no es el propio', () => {
    const c = crear();
    expect(c.puedeAsignar(candidato({ estado: 'NO_EXISTE' }))).toBe(false);
    expect(c.puedeAsignar(candidato({ estado: 'DADO_DE_BAJA' }))).toBe(false);
    expect(c.puedeAsignar(candidato({ estado: 'SIN_CUENTA' }))).toBe(false);
    expect(c.puedeAsignar(candidato({ estado: 'SIN_ACCESO' }))).toBe(true);
    expect(c.puedeAsignar(candidato({ estado: 'CON_ACCESO', esPropio: true }))).toBe(false);
  });

  it('dar acceso envía solo CURP y rol, refresca la lista y ofrece la ficha', async () => {
    confirmacion.confirmar.mockResolvedValue(false);
    servicio.darAcceso.mockReturnValue(of(usuario));
    const c = crear();
    c.candidato.set(candidato({ estado: 'SIN_ACCESO' }));
    c.formRol.controls.rol.setValue('Consulta');
    servicio.listar.mockClear();

    c.darAcceso();

    expect(servicio.darAcceso).toHaveBeenCalledWith({
      curp: 'AAAA010101HMCAAA01',
      rol: 'Consulta',
    });
    expect(toast.success).toHaveBeenCalled();
    expect(servicio.listar).toHaveBeenCalled();
    expect(confirmacion.confirmar).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'exito' }));
    expect(c.candidato()).toBeNull();
  });

  it('dar acceso sin rol no llama al backend', () => {
    const c = crear();
    c.candidato.set(candidato({ estado: 'SIN_ACCESO' }));
    c.darAcceso();
    expect(servicio.darAcceso).not.toHaveBeenCalled();
  });

  it('si el backend rechaza el acceso muestra su mensaje', () => {
    servicio.darAcceso.mockReturnValue(
      throwError(() => ({ error: { message: 'No puedes cambiar tu propio rol' } })),
    );
    const c = crear();
    c.candidato.set(candidato({ estado: 'SIN_ACCESO' }));
    c.formRol.controls.rol.setValue('Consulta');

    c.darAcceso();

    expect(toast.error).toHaveBeenCalledWith('No puedes cambiar tu propio rol');
  });

  it('cambiar rol desde la lista pasa a Dar acceso y busca esa CURP', () => {
    servicio.candidato.mockReturnValue(of(candidato({ estado: 'CON_ACCESO', rol: 'Consulta' })));
    const c = crear();

    c.cambiarRol(usuario);

    expect(router.navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: { pestana: 'acceso' } }),
    );
    expect(servicio.candidato).toHaveBeenCalledWith(usuario.curp);
  });

  it('filtra y ordena la lista en el navegador', () => {
    const c = crear();
    const otro = { ...usuario, id: 8, nombre: 'BEATRIZ RUIZ', roles: ['Registro'] };
    servicio.listar.mockReturnValue(of([otro, usuario]));
    c.cargar();
    expect(c.tabla.filtradas().map((u: UsuarioAcceso) => u.id)).toEqual([7, 8]);

    c.tabla.textoBusqueda.set('ruiz registro');
    expect(c.tabla.filtradas().map((u: UsuarioAcceso) => u.id)).toEqual([8]);
  });

  it('busca por dirección y departamento aunque no se vean, sin acentos', () => {
    const c = crear();
    const otro = { ...usuario, id: 8, direccion: null, departamento: null };
    servicio.listar.mockReturnValue(of([usuario, otro]));
    c.cargar();
    c.tabla.textoBusqueda.set('JURIDICA');
    expect(c.tabla.filtradas().map((u: UsuarioAcceso) => u.id)).toEqual([7]);
    c.tabla.textoBusqueda.set('enlace');
    expect(c.tabla.filtradas().map((u: UsuarioAcceso) => u.id)).toEqual([7]);
  });

  it('la columna de adscripción pone dirección · departamento y el correo pasa al usuario', () => {
    const c = crear();
    const dep = c.columnas.find((x: any) => x.colId === 'dependencia');
    const nom = c.columnas.find((x: any) => x.colId === 'nombre');
    expect(dep.headerName).toBe('Dependencia / dirección');
    expect(dep.cellRendererParams.principal(usuario)).toBe('Contraloría');
    expect(dep.cellRendererParams.secundario(usuario)).toBe(
      'Dirección Jurídica · Departamento de Enlace',
    );
    expect(nom.cellRendererParams.secundario(usuario)).toBe(`${usuario.curp}\nana@correo.com`);
  });

  it('Ficha abre el PDF inline en una pestaña', () => {
    servicio.ficha.mockReturnValue(of(blob));

    const abrir = vi.spyOn(window, 'open').mockReturnValue(null);
    crear().verFicha(usuario);

    expect(servicio.ficha).toHaveBeenCalledWith(7);
    expect(abrir).toHaveBeenCalledWith('', '_blank');
  });

  it('avisa si la ficha no se pudo generar', () => {
    servicio.ficha.mockReturnValue(throwError(() => ({ error: new Blob([]) })));

    crear().verFicha(usuario);

    expect(toast.error).toHaveBeenCalledWith('No se pudo generar la ficha.');
  });

  it('tras dar acceso ofrece la ficha y la descarga con su CURP en el nombre si se acepta', async () => {
    confirmacion.confirmar.mockResolvedValue(true);
    servicio.ficha.mockReturnValue(of(blob));

    const descargas: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      descargas.push(this.download);
    });
    await crear().ofrecerFicha(usuario);

    expect(confirmacion.confirmar).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'exito' }));
    expect(servicio.ficha).toHaveBeenCalledWith(7);
    expect(descargas).toEqual(['ficha-AAAA010101HMCAAA01.pdf']);
  });

  it('no descarga nada si se rechaza la oferta', async () => {
    confirmacion.confirmar.mockResolvedValue(false);

    await crear().ofrecerFicha(usuario);

    expect(servicio.ficha).not.toHaveBeenCalled();
  });

  it('la baja pide confirmación de peligro, ejecuta la baja y refresca la lista', async () => {
    servicio.baja.mockReturnValue(of({ mensaje: 'ok' }));
    confirmacion.confirmar.mockImplementation(
      async (o: { alConfirmar?: () => Promise<unknown> }) => {
        await o.alConfirmar?.();
        return true;
      },
    );
    const c = crear();
    servicio.listar.mockClear();

    await c.baja(usuario);

    expect(confirmacion.confirmar).toHaveBeenCalledWith(
      expect.objectContaining({ tipo: 'peligro' }),
    );
    expect(servicio.baja).toHaveBeenCalledWith(7);
    expect(toast.success).toHaveBeenCalledWith('Usuario dado de baja.');
    expect(servicio.listar).toHaveBeenCalled();
  });

  it('si la baja falla muestra el mensaje del backend', async () => {
    confirmacion.confirmar.mockRejectedValue({
      error: { message: 'No puedes darte de baja a ti mismo' },
    });

    await crear().baja(usuario);

    expect(toast.error).toHaveBeenCalledWith('No puedes darte de baja a ti mismo');
  });

  it('no da de baja si se cancela', async () => {
    confirmacion.confirmar.mockResolvedValue(false);
    await crear().baja(usuario);
    expect(toast.success).not.toHaveBeenCalled();
  });
});
