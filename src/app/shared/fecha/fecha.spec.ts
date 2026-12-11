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
    const abrir = () => clic('.btn-calendario');
    const campo = () => q<HTMLInputElement>('input.entrada');
    /** Escribe de golpe (como pegar) y avisa al campo. */
    const pegar = (texto: string) => {
      campo().value = texto;
      campo().dispatchEvent(new InputEvent('input', { inputType: 'insertFromPaste' }));
      fixture.detectChanges();
    };
    /** Escribe carácter por carácter, como el teclado. */
    const teclear = (texto: string) => {
      for (const ch of texto) {
        campo().value += ch;
        campo().dispatchEvent(new InputEvent('input', { inputType: 'insertText', data: ch }));
      }
      fixture.detectChanges();
    };
    const borrar = () => {
      campo().value = campo().value.slice(0, -1);
      campo().dispatchEvent(new InputEvent('input', { inputType: 'deleteContentBackward' }));
      fixture.detectChanges();
    };
    const salir = () => {
      campo().dispatchEvent(new Event('blur'));
      fixture.detectChanges();
    };
    const enter = () => {
      campo().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
      fixture.detectChanges();
    };
    const error = () => el.querySelector('.error-texto')?.textContent?.trim() ?? null;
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
      campo,
      pegar,
      teclear,
      borrar,
      salir,
      enter,
      error,
      aplicar,
      limpiar,
      abierto,
      escape,
    };
  };

  it('vacío muestra el placeholder y la accesibilidad del campo y del botón', () => {
    const { q, campo } = crear({ etiqueta: 'Fecha DADP:', requerido: true });
    expect(campo().value).toBe('');
    expect(campo().placeholder).toBe('dd-mm-aa');
    expect(campo().maxLength).toBeGreaterThan(0);
    expect(campo().getAttribute('aria-labelledby')).toBe(q('.etiqueta').id);
    expect(q('.etiqueta').textContent?.trim()).toBe('Fecha DADP: *');
    expect(q('.btn-calendario').getAttribute('aria-haspopup')).toBe('dialog');
    expect(q('.btn-calendario').getAttribute('aria-expanded')).toBe('false');
  });

  it('abre un solo calendario con Limpiar y Aplicar', () => {
    const { abrir, abierto, el, q } = crear();
    abrir();
    expect(abierto()).toBe(true);
    expect(el.querySelectorAll('app-calendario-mes').length).toBe(1);
    expect(q('.btn-calendario').getAttribute('aria-expanded')).toBe('true');
    expect(q('[data-accion="limpiar"]').className).toContain('btn--outline');
    expect(q('[data-accion="aplicar"]').className).toContain('btn--primary');
  });

  it('elegir un día no aplica hasta pulsar Aplicar', () => {
    const { abrir, clic, dia, aplicar, q, c, abierto, campo } = crear({ requerido: true });
    abrir();
    expect(q<HTMLButtonElement>('[data-accion="aplicar"]').disabled).toBe(true);
    clic(dia('1 de diciembre de 2026'));
    expect(c.valor()).toBeNull();
    expect(campo().value).toBe('');
    aplicar();
    expect(c.valor()).toBe('2026-12-01');
    expect(abierto()).toBe(false);
    expect(campo().value).toBe('01-12-2026');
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
    expect(document.activeElement).toBe(q('.btn-calendario'));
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

  it('deshabilitado no abre y deshabilita campo y botón', () => {
    const { abrir, abierto, q, campo } = crear({ deshabilitado: true });
    abrir();
    expect(abierto()).toBe(false);
    expect(q<HTMLButtonElement>('.btn-calendario').disabled).toBe(true);
    expect(campo().disabled).toBe(true);
  });

  it('invalido marca aria-invalid', () => {
    const { campo } = crear({ invalido: true });
    expect(campo().getAttribute('aria-invalid')).toBe('true');
  });

  describe('escritura a mano', () => {
    it('clic en el texto abre el calendario y lo tecleado se marca en él', () => {
      const { c, clic, campo, teclear, el } = crear();
      clic(campo());
      expect(el.querySelector('.pop')).not.toBeNull();
      teclear('180826');
      expect(c['borrador']()).toBe('2026-08-18');
      expect(el.querySelector('.pop')).not.toBeNull();
    });

    it('«18-08-26» + salir fija 2026-08-18, emite y muestra dd-mm-aaaa', () => {
      const { c, pegar, salir, campo } = crear();
      const cambios: (string | null)[] = [];
      c.registerOnChange((v) => cambios.push(v));
      pegar('18-08-26');
      expect(c.valor()).toBeNull();
      salir();
      expect(c.valor()).toBe('2026-08-18');
      expect(cambios).toEqual(['2026-08-18']);
      expect(campo().value).toBe('18-08-2026');
    });

    it('Enter también aplica, y salir después no vuelve a emitir', () => {
      const { c, pegar, enter, salir } = crear();
      const cambios: (string | null)[] = [];
      c.registerOnChange((v) => cambios.push(v));
      pegar('18/08/2026');
      enter();
      salir();
      expect(c.valor()).toBe('2026-08-18');
      expect(cambios.length).toBe(1);
    });

    it('máscara: «180826» se muestra «18-08-26» mientras se teclea', () => {
      const { teclear, campo, salir, c } = crear();
      teclear('180826');
      expect(campo().value).toBe('18-08-26');
      salir();
      expect(c.valor()).toBe('2026-08-18');
    });

    it('máscara: acepta año de 4 dígitos y separadores escritos', () => {
      const { teclear, campo } = crear();
      teclear('18082026');
      expect(campo().value).toBe('18-08-2026');
      campo().value = '';
      teclear('1/2/26');
      expect(campo().value).toBe('01-02-26');
    });

    it('Retroceso borra a través de los separadores automáticos', () => {
      const { teclear, borrar, campo } = crear();
      teclear('18082');
      expect(campo().value).toBe('18-08-2');
      borrar();
      expect(campo().value).toBe('18-08');
      borrar();
      expect(campo().value).toBe('18-0');
      borrar();
      expect(campo().value).toBe('18');
      borrar();
      expect(campo().value).toBe('1');
    });

    it('texto inválido muestra error, conserva el valor y no emite', () => {
      const { c, fixture, pegar, salir, error, campo } = crear();
      c.writeValue('2026-03-15');
      fixture.detectChanges();
      const cambios: (string | null)[] = [];
      c.registerOnChange((v) => cambios.push(v));
      pegar('31-02-26');
      salir();
      expect(error()).toBe('Fecha no válida: usa dd-mm-aa');
      expect(campo().getAttribute('aria-invalid')).toBe('true');
      expect(c.valor()).toBe('2026-03-15');
      expect(cambios).toEqual([]);
      pegar('1');
      expect(error()).toBeNull();
    });

    it('fecha futura se rechaza sin permitirFuturos y se acepta con él', () => {
      const a = crear();
      a.pegar('02-12-26');
      a.salir();
      expect(a.error()).toBe('No se permiten fechas futuras');
      expect(a.c.valor()).toBeNull();

      const b = crear({ permitirFuturos: true });
      b.pegar('02-12-26');
      b.salir();
      expect(b.error()).toBeNull();
      expect(b.c.valor()).toBe('2026-12-02');
    });

    it('respeta minimo, maximo y anioMinimo', () => {
      const a = crear({ minimo: '2026-11-10', maximo: '2026-11-20' });
      a.pegar('09-11-26');
      a.salir();
      expect(a.error()).toBe('La fecha está fuera del rango permitido');
      a.pegar('15-11-26');
      a.salir();
      expect(a.c.valor()).toBe('2026-11-15');

      const b = crear({ anioMinimo: 2024 });
      b.pegar('01-01-23');
      b.salir();
      expect(b.c.valor()).toBeNull();
      expect(b.error()).not.toBeNull();
    });

    it('vacío al salir: opcional borra el valor; requerido lo restaura', () => {
      const a = crear({ requerido: false });
      a.c.writeValue('2026-11-05');
      a.fixture.detectChanges();
      a.pegar('');
      a.salir();
      expect(a.c.valor()).toBeNull();

      const b = crear({ requerido: true });
      b.c.writeValue('2026-11-05');
      b.fixture.detectChanges();
      b.pegar('');
      b.salir();
      expect(b.c.valor()).toBe('2026-11-05');
      expect(b.campo().value).toBe('05-11-2026');
    });

    it('al elegir en el calendario el campo muestra esa fecha', () => {
      const { abrir, clic, dia, aplicar, campo, pegar, salir } = crear();
      pegar('18-08-26');
      salir();
      abrir();
      clic(dia('17 de agosto de 2026'));
      aplicar();
      expect(campo().value).toBe('17-08-2026');
    });

    it('lo escrito queda preseleccionado al abrir el calendario', () => {
      const { abrir, pegar, salir, q } = crear();
      pegar('18-08-26');
      salir();
      abrir();
      expect(q('app-calendario-mes').textContent).toContain('Agosto');
    });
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
      expect(el.querySelector<HTMLInputElement>('input.entrada')!.value).toBe('05-11-2026');
    });

    it('escribe «AAAA-MM-DD» al aplicar y null al vaciar', () => {
      const { fixture, el, control } = montar();
      (el.querySelector('.btn-calendario') as HTMLElement).click();
      fixture.detectChanges();
      (el.querySelector('button[aria-label="1 de diciembre de 2026"]') as HTMLElement).click();
      fixture.detectChanges();
      (el.querySelector('[data-accion="aplicar"]') as HTMLElement).click();
      fixture.detectChanges();
      expect(control.value).toBe('2026-12-01');

      control.setValue(null);
      fixture.detectChanges();
      expect(el.querySelector<HTMLInputElement>('input.entrada')!.value).toBe('');
    });

    it('con requerido y control inválido y tocado marca el campo', () => {
      const { fixture, el, control } = montar();
      control.markAsTouched();
      fixture.detectChanges();
      const campo = el.querySelector('input.entrada') as HTMLElement;
      (el.querySelector('.btn-calendario') as HTMLElement).click();
      fixture.detectChanges();
      expect(campo.getAttribute('aria-invalid')).toBe('true');
    });

    it('control deshabilitado deshabilita campo y botón', () => {
      const { fixture, el, control } = montar();
      control.disable();
      fixture.detectChanges();
      expect((el.querySelector('.btn-calendario') as HTMLButtonElement).disabled).toBe(true);
      expect((el.querySelector('input.entrada') as HTMLInputElement).disabled).toBe(true);
    });
  });
});
