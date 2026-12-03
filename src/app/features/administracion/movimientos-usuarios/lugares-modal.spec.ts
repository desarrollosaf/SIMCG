import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { MovimientosUsuariosService } from '../../../core/services/movimientos-usuarios.service';
import { ToastService } from '../../../core/services/toast.service';
import { ConfirmacionService } from '../../../shared/confirmacion/confirmacion.service';
import { LugaresModal } from './lugares-modal';

describe('LugaresModal', () => {
  const lugar = { id: 1, nombre: 'SAF', ipORango: '187.190.144.83' };
  const servicio = {
    lugares: vi.fn(),
    crearLugar: vi.fn(),
    actualizarLugar: vi.fn(),
    eliminarLugar: vi.fn(),
  };
  const toast = { success: vi.fn(), error: vi.fn(), errorHttp: vi.fn() };
  const confirmacion = { confirmar: vi.fn() };

  const crear = (): any => {
    TestBed.overrideComponent(LugaresModal, { set: { template: '', imports: [] } });
    return TestBed.createComponent(LugaresModal).componentInstance;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    servicio.lugares.mockReturnValue(of([lugar]));
    TestBed.configureTestingModule({
      providers: [
        { provide: MovimientosUsuariosService, useValue: servicio },
        { provide: ToastService, useValue: toast },
        { provide: ConfirmacionService, useValue: confirmacion },
      ],
    });
  });

  it('carga el catálogo al abrir', () => {
    const c = crear();
    c.ngOnInit();
    expect(c.lugares()).toEqual([lugar]);
    expect(c.cargando()).toBe(false);
  });

  it('si no carga muestra el error', () => {
    const error = new HttpErrorResponse({ status: 500 });
    servicio.lugares.mockReturnValue(throwError(() => error));
    const c = crear();
    c.ngOnInit();
    expect(c.conError()).toBe(true);
    expect(toast.errorHttp).toHaveBeenCalledWith(error, expect.any(String));
  });

  it('no guarda un lugar con una IP que no es IPv4 ni CIDR', () => {
    const c = crear();
    c.form.setValue({ nombre: 'Sede', ipORango: '999.1.1.1' });
    c.guardar();
    expect(servicio.crearLugar).not.toHaveBeenCalled();
    expect(c.invalido('ipORango')).toBe(true);
  });

  it('exige nombre', () => {
    const c = crear();
    c.form.setValue({ nombre: '', ipORango: '10.0.0.0/8' });
    c.guardar();
    expect(servicio.crearLugar).not.toHaveBeenCalled();
    expect(c.invalido('nombre')).toBe(true);
  });

  it('agrega un lugar, recarga y avisa a la bitácora', () => {
    servicio.crearLugar.mockReturnValue(of({ id: 2, nombre: 'Sede', ipORango: '10.0.0.0/8' }));
    const c = crear();
    const cambio = vi.fn();
    c.cambio.subscribe(cambio);
    c.form.setValue({ nombre: ' Sede ', ipORango: ' 10.0.0.0/8 ' });
    c.guardar();
    expect(servicio.crearLugar).toHaveBeenCalledWith({ nombre: 'Sede', ipORango: '10.0.0.0/8' });
    expect(toast.success).toHaveBeenCalledWith('Lugar agregado.');
    expect(servicio.lugares).toHaveBeenCalled();
    expect(cambio).toHaveBeenCalled();
    expect(c.form.getRawValue()).toEqual({ nombre: '', ipORango: '' });
  });

  it('edita un lugar existente', () => {
    servicio.actualizarLugar.mockReturnValue(of(lugar));
    const c = crear();
    c.editar(lugar);
    expect(c.editando()).toEqual(lugar);
    expect(c.form.getRawValue()).toEqual({ nombre: 'SAF', ipORango: '187.190.144.83' });
    c.form.patchValue({ nombre: 'SAF Toluca' });
    c.guardar();
    expect(servicio.actualizarLugar).toHaveBeenCalledWith(1, {
      nombre: 'SAF Toluca',
      ipORango: '187.190.144.83',
    });
    expect(toast.success).toHaveBeenCalledWith('Lugar actualizado.');
    expect(c.editando()).toBeNull();
  });

  it('muestra el mensaje del servidor si la IP ya existe', () => {
    servicio.crearLugar.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { message: 'Ya existe un lugar con 1.1.1.1 (SAF)' },
          }),
      ),
    );
    const c = crear();
    c.form.setValue({ nombre: 'Otro', ipORango: '1.1.1.1' });
    c.guardar();
    expect(toast.error).toHaveBeenCalledWith('Ya existe un lugar con 1.1.1.1 (SAF)');
    expect(c.guardando()).toBe(false);
  });

  it('elimina con confirmación', async () => {
    servicio.eliminarLugar.mockReturnValue(of({ mensaje: 'ok' }));
    confirmacion.confirmar.mockImplementation(
      async (o: { alConfirmar: () => Promise<unknown> }) => {
        await o.alConfirmar();
        return true;
      },
    );
    const c = crear();
    const cambio = vi.fn();
    c.cambio.subscribe(cambio);
    await c.eliminar(lugar);
    expect(servicio.eliminarLugar).toHaveBeenCalledWith(1);
    expect(toast.success).toHaveBeenCalledWith('Lugar eliminado.');
    expect(cambio).toHaveBeenCalled();
  });

  it('si no se confirma no elimina nada', async () => {
    confirmacion.confirmar.mockResolvedValue(false);
    const c = crear();
    await c.eliminar(lugar);
    expect(servicio.eliminarLugar).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });
});
