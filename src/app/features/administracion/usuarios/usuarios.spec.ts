import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { UsuarioAcceso, UsuariosService } from '../../../core/services/usuarios.service';
import { ConfirmacionService } from '../../../shared/confirmacion/confirmacion.service';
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
    TestBed.configureTestingModule({
      providers: [
        { provide: UsuariosService, useValue: servicio },
        { provide: ToastService, useValue: toast },
        { provide: ConfirmacionService, useValue: confirmacion },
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
    expect(descargas).toEqual(['ficha.pdf']);
  });

  it('no descarga nada si se rechaza la oferta', async () => {
    confirmacion.confirmar.mockResolvedValue(false);

    await crear().ofrecerFicha(usuario);

    expect(servicio.ficha).not.toHaveBeenCalled();
  });

  it('la baja pide confirmación de peligro, ejecuta la baja y refresca la lista', async () => {
    servicio.baja.mockReturnValue(of({ mensaje: 'ok' }));
    confirmacion.confirmar.mockImplementation(async (o: { alConfirmar?: () => Promise<unknown> }) => {
      await o.alConfirmar?.();
      return true;
    });
    const c = crear();
    servicio.listar.mockClear();

    await c.baja(usuario);

    expect(confirmacion.confirmar).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'peligro' }));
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
