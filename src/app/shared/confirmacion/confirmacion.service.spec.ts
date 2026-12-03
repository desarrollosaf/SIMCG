import { TestBed } from '@angular/core/testing';
import { ConfirmacionHost } from './confirmacion-host';
import { ConfirmacionService } from './confirmacion.service';

describe('ConfirmacionService', () => {
  it('resuelve true al confirmar y false al cancelar', async () => {
    const servicio = TestBed.inject(ConfirmacionService);

    const si = servicio.confirmar({ titulo: 'T', mensaje: 'M' });
    expect(servicio.actual()?.titulo).toBe('T');
    servicio.actual()!.responder(true);
    expect(await si).toBe(true);
    expect(servicio.actual()).toBeNull();

    const no = servicio.confirmar({ titulo: 'T', mensaje: 'M' });
    servicio.actual()!.responder(false);
    expect(await no).toBe(false);
  });

  it('una confirmación nueva cancela la anterior pendiente', async () => {
    const servicio = TestBed.inject(ConfirmacionService);
    const primera = servicio.confirmar({ titulo: 'A', mensaje: 'M' });
    const segunda = servicio.confirmar({ titulo: 'B', mensaje: 'M' });
    expect(await primera).toBe(false);
    servicio.actual()!.responder(true);
    expect(await segunda).toBe(true);
  });
});

describe('ConfirmacionService con alConfirmar', () => {
  it('rechaza con el error si la acción falla y cierra el modal', async () => {
    const servicio = TestBed.inject(ConfirmacionService);
    const promesa = servicio.confirmar({
      titulo: 'T',
      mensaje: 'M',
      alConfirmar: () => Promise.reject(new Error('falló')),
    });
    void servicio.actual()!.confirmar();
    await expect(promesa).rejects.toThrow('falló');
    expect(servicio.actual()).toBeNull();
  });

  it('no permite cancelar mientras procesa', async () => {
    const servicio = TestBed.inject(ConfirmacionService);
    let terminar!: () => void;
    const promesa = servicio.confirmar({
      titulo: 'T',
      mensaje: 'M',
      alConfirmar: () => new Promise<void>((r) => (terminar = r)),
    });
    const solicitud = servicio.actual()!;
    void solicitud.confirmar();
    solicitud.responder(false);
    expect(servicio.actual()).toBe(solicitud);
    terminar();
    expect(await promesa).toBe(true);
  });
});

describe('ConfirmacionHost', () => {
  it('muestra la solicitud y responde desde los botones', async () => {
    const fixture = TestBed.createComponent(ConfirmacionHost);
    const servicio = TestBed.inject(ConfirmacionService);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-modal')).toBeNull();

    const promesa = servicio.confirmar({
      titulo: '¿Eliminar?',
      mensaje: 'Sin vuelta atrás',
      textoConfirmar: 'Sí, eliminar',
      peligro: true,
    });
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Sin vuelta atrás');
    const botones = el.querySelectorAll<HTMLButtonElement>('.modal__pie button');
    expect(botones[1].textContent).toContain('Sí, eliminar');
    expect(botones[1].classList.contains('btn--peligro')).toBe(true);
    expect(el.querySelector('.aviso')?.getAttribute('data-tipo')).toBe('peligro');
    botones[1].click();
    expect(await promesa).toBe(true);
  });

  it('muestra icono por tipo, detalle y enfoca Cancelar solo en peligro', () => {
    const fixture = TestBed.createComponent(ConfirmacionHost);
    const servicio = TestBed.inject(ConfirmacionService);
    fixture.detectChanges();

    void servicio.confirmar({ titulo: 'T', mensaje: 'M', tipo: 'exito', detalle: 'archivo.pdf' });
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.aviso')?.getAttribute('data-tipo')).toBe('exito');
    expect(el.querySelector('.aviso__detalle')?.textContent).toContain('archivo.pdf');
    expect(el.querySelector('.aviso__icono svg')).not.toBeNull();
    const botones = el.querySelectorAll<HTMLButtonElement>('.modal__pie button');
    expect(botones[1].classList.contains('btn--primary')).toBe(true);
    expect(botones[1].hasAttribute('cdkfocusinitial')).toBe(true);
    expect(botones[0].hasAttribute('cdkfocusinitial')).toBe(false);

    void servicio.confirmar({ titulo: 'T', mensaje: 'M', peligro: true });
    fixture.detectChanges();
    const b2 = el.querySelectorAll<HTMLButtonElement>('.modal__pie button');
    expect(b2[0].hasAttribute('cdkfocusinitial')).toBe(true);
    expect(b2[1].hasAttribute('cdkfocusinitial')).toBe(false);
  });

  it('el botón puede mostrar un texto propio mientras procesa', async () => {
    const svc = TestBed.inject(ConfirmacionService);
    void svc.confirmar({
      titulo: 't',
      mensaje: 'm',
      textoProcesando: 'Importando 3 registros…',
      alConfirmar: () => new Promise(() => undefined),
    });
    expect(svc.actual()?.textoProcesando).toBe('Importando 3 registros…');
  });

  it('con alConfirmar muestra Procesando…, deshabilita los botones y cierra al terminar', async () => {
    const fixture = TestBed.createComponent(ConfirmacionHost);
    const servicio = TestBed.inject(ConfirmacionService);
    fixture.detectChanges();
    let terminar!: () => void;
    const accion = vi.fn(() => new Promise<void>((r) => (terminar = r)));

    const promesa = servicio.confirmar({ titulo: 'T', mensaje: 'M', alConfirmar: accion });
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    el.querySelectorAll<HTMLButtonElement>('.modal__pie button')[1].click();
    fixture.detectChanges();

    const botones = el.querySelectorAll<HTMLButtonElement>('.modal__pie button');
    expect(botones[1].textContent).toContain('Procesando…');
    expect(botones[0].disabled).toBe(true);
    expect(botones[1].disabled).toBe(true);
    expect(servicio.actual()).not.toBeNull();

    terminar();
    expect(await promesa).toBe(true);
    expect(accion).toHaveBeenCalledTimes(1);
    expect(servicio.actual()).toBeNull();
  });
});
