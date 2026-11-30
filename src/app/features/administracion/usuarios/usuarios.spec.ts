import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import Swal from 'sweetalert2';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { UsuarioAcceso, UsuariosService } from '../../../core/services/usuarios.service';
import { Usuarios } from './usuarios';

const usuario: UsuarioAcceso = {
  id: 7,
  nombre: 'ANA LOPEZ',
  curp: 'AAAA010101HMCAAA01',
  dependencia: 'Contraloría',
  email: 'ana@correo.com',
  roles: ['Consulta'],
  verificacion: true,
};

describe('Usuarios', () => {
  const servicio = { listar: vi.fn(), darAcceso: vi.fn(), baja: vi.fn(), ficha: vi.fn() };
  const toast = { success: vi.fn(), error: vi.fn() };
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
    TestBed.configureTestingModule({
      providers: [
        { provide: UsuariosService, useValue: servicio },
        { provide: ToastService, useValue: toast },
        { provide: AuthService, useValue: { currentUser: () => ({ id: 1 }) } },
      ],
    });
  });

  it('la lista tiene la columna Ficha además de Baja', () => {
    const c = crear();
    const etiquetas = c.columnas.map((col: any) => col.cellRendererParams?.label).filter(Boolean);
    expect(etiquetas).toEqual(['Ficha', 'Baja']);
  });

  it('Ficha abre el PDF inline en una pestaña', () => {
    servicio.ficha.mockReturnValue(of(blob));

    const abrir = vi.spyOn(window, 'open').mockReturnValue(null);
    crear().verFicha(usuario);

    expect(servicio.ficha).toHaveBeenCalledWith(7);
    expect(abrir).toHaveBeenCalledWith('blob:ficha', '_blank');
  });

  it('avisa si la ficha no se pudo generar', () => {
    servicio.ficha.mockReturnValue(throwError(() => ({ error: new Blob([]) })));

    crear().verFicha(usuario);

    expect(toast.error).toHaveBeenCalledWith('No se pudo generar la ficha.');
  });

  it('tras dar acceso ofrece la ficha y la descarga como ficha.pdf si se acepta', async () => {
    vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: true } as never);
    servicio.ficha.mockReturnValue(of(blob));

    const descargas: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      descargas.push(this.download);
    });
    crear().ofrecerFicha(usuario);
    await new Promise((r) => setTimeout(r));

    expect(servicio.ficha).toHaveBeenCalledWith(7);
    expect(descargas).toEqual(['ficha.pdf']);
  });

  it('no descarga nada si se rechaza la oferta', async () => {
    vi.spyOn(Swal, 'fire').mockResolvedValue({ isConfirmed: false } as never);

    crear().ofrecerFicha(usuario);
    await new Promise((r) => setTimeout(r));

    expect(servicio.ficha).not.toHaveBeenCalled();
  });
});
