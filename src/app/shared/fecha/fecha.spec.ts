import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Fecha } from './fecha';

@Component({
  standalone: true,
  imports: [Fecha, ReactiveFormsModule],
  template: `<app-fecha etiqueta="Fecha de prueba" [requerido]="true" [formControl]="control" />`,
})
class Anfitrion {
  control = new FormControl<string | null>(null, Validators.required);
}

describe('Fecha', () => {
  beforeEach(() => {
    // Hoy = 1 de diciembre de 2026 (hora local).
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 1, 10, 0, 0));
  });
  afterEach(() => vi.useRealTimers());

  const crear = (entradas: Record<string, unknown> = {}) => {
    const fixture = TestBed.createComponent(Fecha);
    for (const [k, v] of Object.entries(entradas)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const q = <T extends HTMLElement = HTMLElement>(sel: string) => el.querySelector<T>(sel)!;
    const clic = (sel: string | HTMLElement) => {
      (typeof sel === 'string' ? q(sel) : sel).click();
      fixture.detectChanges();
    };
    const dia = (etiqueta: string) => q<HTMLButtonElement>(`button[aria-label="${etiqueta}"]`);
    const abrir = () => clic('.campo-fecha');
    const aplicar = () => clic('[data-accion="aplicar"]');
    const limpiar = () => clic('[data-accion="limpiar"]');
    const abierto = () => el.querySelector('.pop') !== null;
    const escape = () => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();
    };
    return {
      fixture,
      el,
      c: fixture.componentInstance,
      q,
      clic,
      dia,
      abrir,
      aplicar,
      limpiar,
      abierto,
      escape,
    };
  };

  it('vacío muestra el texto de ayuda y accesibilidad del botón', () => {
    const { q } = crear({ etiqueta: 'Fecha DADP:', requerido: true });
    expect(q('.campo-fecha').textContent).toContain('Elige una fecha');
    expect(q('.etiqueta').textContent?.trim()).toBe('Fecha DADP: *');
    expect(q('.campo-fecha').getAttribute('aria-haspopup')).toBe('dialog');
    expect(q('.campo-fecha').getAttribute('aria-expanded')).toBe('false');
  });

  it('abre un solo calendario con Limpiar y Aplicar', () => {
    const { abrir, abierto, el, q } = crear();
    abrir();
    expect(abierto()).toBe(true);
    expect(el.querySelectorAll('app-calendario-mes').length).toBe(1);
    expect(q('.campo-fecha').getAttribute('aria-expanded')).toBe('true');
    expect(q('[data-accion="limpiar"]').className).toContain('btn--outline');
    expect(q('[data-accion="aplicar"]').className).toContain('btn--primary');
  });

  it('elegir un día no aplica hasta pulsar Aplicar', () => {
    const { abrir, clic, dia, aplicar, q, c, abierto } = crear({ requerido: true });
    abrir();
    expect(q<HTMLButtonElement>('[data-accion="aplicar"]').disabled).toBe(true);
    clic(dia('1 de diciembre de 2026'));
    expect(c.valor()).toBeNull();
    expect(q('.campo-fecha').textContent).toContain('Elige una fecha');
    aplicar();
    expect(c.valor()).toBe('2026-12-01');
    expect(abierto()).toBe(false);
    expect(q('.campo-fecha').textContent).toContain('01/12/2026');
  });

  it('Limpiar borra el borrador sin cerrar; requerido no deja aplicar vacío', () => {
    const { abrir, clic, dia, limpiar, abierto, q, c } = crear({ requerido: true });
    abrir();
    clic(dia('1 de diciembre de 2026'));
    expect(q<HTMLButtonElement>('[data-accion="aplicar"]').disabled).toBe(false);
    limpiar();
    expect(abierto()).toBe(true);
    expect(q<HTMLButtonElement>('[data-accion="aplicar"]').disabled).toBe(true);
    expect(c.valor()).toBeNull();
  });

  it('no requerido: Limpiar y Aplicar dejan null', () => {
    const { c, abrir, limpiar, aplicar, q } = crear({ requerido: false });
    c.writeValue('2026-11-05');
    abrir();
    limpiar();
    expect(q<HTMLButtonElement>('[data-accion="aplicar"]').disabled).toBe(false);
    aplicar();
    expect(c.valor()).toBeNull();
  });

  it('Escape descarta el borrador y regresa el foco al botón', () => {
    const { el, abrir, clic, dia, escape, abierto, c, q } = crear();
    document.body.appendChild(el);
    abrir();
    clic(dia('1 de diciembre de 2026'));
    escape();
    expect(abierto()).toBe(false);
    expect(c.valor()).toBeNull();
    expect(document.activeElement).toBe(q('.campo-fecha'));
  });

  it('clic fuera descarta el borrador', () => {
    const { fixture, abrir, clic, dia, abierto, c } = crear();
    abrir();
    clic(dia('1 de diciembre de 2026'));
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    fixture.detectChanges();
    expect(abierto()).toBe(false);
    expect(c.valor()).toBeNull();
  });

  it('sin permitirFuturos deshabilita los días posteriores a hoy', () => {
    const { abrir, dia } = crear();
    abrir();
    expect(dia('1 de diciembre de 2026').disabled).toBe(false);
    // Diciembre 2026 tiene 31 días; el 2 ya es futuro.
    expect(dia('2 de diciembre de 2026').disabled).toBe(true);
  });

  it('permitirFuturos habilita días posteriores a hoy', () => {
    const { abrir, dia } = crear({ permitirFuturos: true });
    abrir();
    expect(dia('2 de diciembre de 2026').disabled).toBe(false);
  });

  it('minimo y maximo deshabilitan los días fuera de rango', () => {
    const { abrir, dia } = crear({ minimo: '2026-11-10', maximo: '2026-11-20' });
    abrir();
    // Sin valor, abre en el mes más cercano dentro del rango (noviembre).
    expect(dia('9 de noviembre de 2026').disabled).toBe(true);
    expect(dia('10 de noviembre de 2026').disabled).toBe(false);
    expect(dia('20 de noviembre de 2026').disabled).toBe(false);
    expect(dia('21 de noviembre de 2026').disabled).toBe(true);
  });

  it('con valor abre en su mes y lo marca', () => {
    const { c, abrir, q } = crear();
    c.writeValue('2026-03-15');
    abrir();
    expect(q('app-calendario-mes').textContent).toContain('Marzo');
  });

  it('deshabilitado no abre', () => {
    const { abrir, abierto, q } = crear({ deshabilitado: true });
    abrir();
    expect(abierto()).toBe(false);
    expect(q<HTMLButtonElement>('.campo-fecha').disabled).toBe(true);
  });

  it('invalido marca aria-invalid', () => {
    const { q } = crear({ invalido: true });
    expect(q('.campo-fecha').getAttribute('aria-invalid')).toBe('true');
  });

  describe('con formulario reactivo', () => {
    const montar = () => {
      const fixture = TestBed.createComponent(Anfitrion);
      fixture.detectChanges();
      const el: HTMLElement = fixture.nativeElement;
      return { fixture, el, control: fixture.componentInstance.control };
    };

    it('lee el valor del control', () => {
      const { fixture, el, control } = montar();
      control.setValue('2026-11-05');
      fixture.detectChanges();
      expect(el.querySelector('.campo-fecha')!.textContent).toContain('05/11/2026');
    });

    it('escribe «AAAA-MM-DD» al aplicar y null al vaciar', () => {
      const { fixture, el, control } = montar();
      (el.querySelector('.campo-fecha') as HTMLElement).click();
      fixture.detectChanges();
      (el.querySelector('button[aria-label="1 de diciembre de 2026"]') as HTMLElement).click();
      fixture.detectChanges();
      (el.querySelector('[data-accion="aplicar"]') as HTMLElement).click();
      fixture.detectChanges();
      expect(control.value).toBe('2026-12-01');

      control.setValue(null);
      fixture.detectChanges();
      expect(el.querySelector('.campo-fecha')!.textContent).toContain('Elige una fecha');
    });

    it('con requerido y control inválido y tocado marca el campo', () => {
      const { fixture, el, control } = montar();
      control.markAsTouched();
      fixture.detectChanges();
      const boton = el.querySelector('.campo-fecha') as HTMLElement;
      boton.click();
      fixture.detectChanges();
      expect(boton.getAttribute('aria-invalid')).toBe('true');
    });

    it('control deshabilitado deshabilita el botón', () => {
      const { fixture, el, control } = montar();
      control.disable();
      fixture.detectChanges();
      expect((el.querySelector('.campo-fecha') as HTMLButtonElement).disabled).toBe(true);
    });
  });
});
