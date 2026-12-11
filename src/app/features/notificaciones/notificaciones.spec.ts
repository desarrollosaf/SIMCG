import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { CatalogosService } from '../../core/services/catalogos.service';
import { NotificacionesService } from '../../core/services/notificaciones.service';
import { ToastService } from '../../core/services/toast.service';
import { ConfirmacionService } from '../../shared/confirmacion/confirmacion.service';
import { Notificaciones } from './notificaciones';

describe('Notificaciones', () => {
  const servicio = { destinatarios: vi.fn(), enviar: vi.fn(), estado: vi.fn() };
  const catalogos = { dependencias: vi.fn(), direcciones: vi.fn() };
  const toast = { success: vi.fn(), error: vi.fn(), errorHttp: vi.fn() };
  const confirmacion = { confirmar: vi.fn() };

  const resumen = { total: 3, omitidosConclusion: 1 };
  const estado = {
    id: 'abc',
    estado: 'enviando' as const,
    encabezado: 'AVISO',
    total: 3,
    enviados: 0,
    fallidos: 0,
    errores: [],
    motivo: null,
    inicio: '2026-12-01T00:00:00Z',
    fin: null,
  };

  const crear = (): any => {
    TestBed.overrideComponent(Notificaciones, { set: { template: '', imports: [] } });
    return TestBed.createComponent(Notificaciones).componentInstance;
  };

  const llenar = (c: any) => {
    c.encabezado.set('AVISO');
    c.dependencia.set('4');
    c.mensaje.set('Hola');
  };

  beforeEach(() => {
    vi.clearAllMocks();
    catalogos.dependencias.mockReturnValue(of([{ id: 4, nombre: 'Dep' }]));
    catalogos.direcciones.mockReturnValue(of([{ id: 8, nombre: 'Dir', dependenciaId: 4 }]));
    servicio.destinatarios.mockReturnValue(of(resumen));
    servicio.enviar.mockReturnValue(of(estado));
    TestBed.configureTestingModule({
      providers: [
        { provide: NotificacionesService, useValue: servicio },
        { provide: CatalogosService, useValue: catalogos },
        { provide: ToastService, useValue: toast },
        { provide: ConfirmacionService, useValue: confirmacion },
      ],
    });
  });

  it('carga dependencias y, al elegir una, sus direcciones', () => {
    const c = crear();
    expect(c.dependencias()).toEqual([{ id: 4, nombre: 'Dep' }]);
    c.alCambiarDependencia({ target: { value: '4' } });
    expect(catalogos.direcciones).toHaveBeenCalledWith(4);
    expect(c.direcciones().length).toBe(1);
    c.direccion.set('8');
    c.alCambiarDependencia({ target: { value: '' } });
    expect(c.direccion()).toBe('');
    expect(c.direcciones()).toEqual([]);
  });

  it('el encabezado se escribe en mayúsculas', () => {
    const c = crear();
    c.alEscribir('encabezado', { target: { value: 'aviso ñandú' } });
    expect(c.encabezado()).toBe('AVISO ÑANDÚ');
  });

  it('no envía con campos obligatorios vacíos', async () => {
    const c = crear();
    await c.enviar();
    expect(toast.error).toHaveBeenCalled();
    expect(servicio.destinatarios).not.toHaveBeenCalled();
  });

  it('cuenta destinatarios y pide confirmación con el total antes de enviar', async () => {
    const c = crear();
    llenar(c);
    confirmacion.confirmar.mockResolvedValue(false);
    await c.enviar();
    expect(servicio.destinatarios).toHaveBeenCalledWith(4, null);
    const opciones = confirmacion.confirmar.mock.calls[0][0];
    expect(opciones.mensaje).toContain('3 servidores públicos');
    expect(servicio.enviar).not.toHaveBeenCalled();
    expect(c.trabajando()).toBe(false);
  });

  it('al confirmar manda el formulario (con dirección e imagen) y sigue el avance', async () => {
    vi.useFakeTimers();
    try {
      const c = crear();
      llenar(c);
      c.direccion.set('8');
      const imagen = new File(['x'], 'a.png', { type: 'image/png' });
      c.imagen.set(imagen);
      confirmacion.confirmar.mockImplementation((o: any) => o.alConfirmar().then(() => true));
      servicio.estado.mockReturnValue(of({ ...estado, estado: 'terminado', enviados: 3 }));
      await c.enviar();
      expect(servicio.enviar).toHaveBeenCalledWith({
        encabezado: 'AVISO',
        dependencia: 4,
        direccion: 8,
        mensaje: 'Hola',
        imagen,
      });
      expect(c.envio().id).toBe('abc');
      vi.advanceTimersByTime(2100);
      expect(c.envio().estado).toBe('terminado');
      expect(toast.success).toHaveBeenCalled();
      expect(c.encabezado()).toBe('');
    } finally {
      vi.useRealTimers();
    }
  });

  it('si no se envió ninguno avisa que no se pudo enviar, con el motivo', async () => {
    vi.useFakeTimers();
    try {
      const c = crear();
      llenar(c);
      confirmacion.confirmar.mockImplementation((o: any) => o.alConfirmar().then(() => true));
      servicio.estado.mockReturnValue(
        of({
          ...estado,
          estado: 'terminado',
          enviados: 0,
          fallidos: 3,
          motivo: 'No se pudo enviar el correo: no hay conexión.',
        }),
      );
      await c.enviar();
      vi.advanceTimersByTime(2100);
      expect(toast.error).toHaveBeenCalledWith(
        'No se pudo enviar la notificación. No se pudo enviar el correo: no hay conexión.',
      );
      expect(toast.success).not.toHaveBeenCalledWith(
        expect.stringContaining('Notificación enviada'),
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('con envíos parciales muestra cuántos se enviaron y cuántos fallaron', async () => {
    vi.useFakeTimers();
    try {
      const c = crear();
      llenar(c);
      confirmacion.confirmar.mockImplementation((o: any) => o.alConfirmar().then(() => true));
      servicio.estado.mockReturnValue(
        of({ ...estado, estado: 'terminado', enviados: 2, fallidos: 1 }),
      );
      await c.enviar();
      vi.advanceTimersByTime(2100);
      expect(toast.error).toHaveBeenCalledWith('Se enviaron 2 y fallaron 1.');
    } finally {
      vi.useRealTimers();
    }
  });

  it('avisa si no hay destinatarios y no pide confirmación', async () => {
    servicio.destinatarios.mockReturnValue(of({ ...resumen, total: 0 }));
    const c = crear();
    llenar(c);
    await c.enviar();
    expect(confirmacion.confirmar).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalled();
  });

  it('muestra el error si falla el conteo o el envío', async () => {
    const c = crear();
    llenar(c);
    servicio.destinatarios.mockReturnValue(throwError(() => ({ status: 500 })));
    await c.enviar();
    expect(toast.errorHttp).toHaveBeenCalledTimes(1);
    servicio.destinatarios.mockReturnValue(of(resumen));
    confirmacion.confirmar.mockRejectedValue({ status: 409 });
    await c.enviar();
    expect(toast.errorHttp).toHaveBeenCalledTimes(2);
    expect(c.trabajando()).toBe(false);
  });

  it('textoOmitidos describe los omitidos por conclusión', () => {
    const c = crear();
    expect(c.textoOmitidos({ ...resumen, omitidosConclusion: 0 })).toBe('');
    expect(c.textoOmitidos(resumen)).toBe(' (1 omitido por conclusión)');
  });
});
