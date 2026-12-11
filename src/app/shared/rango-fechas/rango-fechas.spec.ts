import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RangoFechas, ValorRangoFechas, aIso } from './rango-fechas';

@Component({
  standalone: true,
  imports: [RangoFechas, ReactiveFormsModule],
  template: `<app-rango-fechas [formControl]="control" />`,
})
class Anfitrion {
  control = new FormControl<ValorRangoFechas>({ inicio: null, fin: null });
}

type Cual = 'ini' | 'fin';

describe('RangoFechas', () => {
  beforeEach(() => {
    // Hoy = 1 de diciembre de 2026 (hora local).
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 1, 10, 0, 0));
  });
  afterEach(() => vi.useRealTimers());

  const crear = (entradas: Record<string, unknown> = {}) => {
    const fixture = TestBed.createComponent(RangoFechas);
    for (const [k, v] of Object.entries(entradas)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const q = <T extends HTMLElement = HTMLElement>(sel: string) => el.querySelector<T>(sel)!;
    const clic = (sel: string | HTMLElement) => {
      (typeof sel === 'string' ? q(sel) : sel).click();
      fixture.detectChanges();
    };
    const cal = (cual: Cual) => q(`[data-cal="${cual}"]`);
    /** Botón con aria-label dentro de uno de los dos calendarios. */
    const dia = (cual: Cual, etiqueta: string) =>
      cal(cual).querySelector<HTMLButtonElement>(`button[aria-label="${etiqueta}"]`)!;
    const nav = (cual: Cual, etiqueta: 'Anterior' | 'Siguiente') =>
      clic(cal(cual).querySelector<HTMLButtonElement>(`button[aria-label="${etiqueta}"]`)!);
    const vista = (cual: Cual, tipo: 'meses' | 'anios') =>
      clic(cal(cual).querySelector<HTMLButtonElement>(`[data-vista="${tipo}"]`)!);
    const anioBtn = (cual: Cual, anio: string) =>
      Array.from(
        cal(cual).querySelectorAll<HTMLButtonElement>('[data-cuerpo="anios"] button'),
      ).find((b) => b.textContent?.trim() === anio)!;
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
      cal,
      dia,
      nav,
      vista,
      anioBtn,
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

  it('vacío muestra el placeholder y la etiqueta con asterisco', () => {
    const { q, campo } = crear();
    expect(campo().placeholder).toBe('dd-mm-aa - dd-mm-aa');
    expect(campo().maxLength).toBeGreaterThan(0);
    expect(campo().getAttribute('aria-labelledby')).toBe(q('.etiqueta').id);
    expect(q('.etiqueta').textContent?.trim()).toBe('Periodo *');
  });

  it('al abrir muestra dos calendarios: Inicio (mes anterior) y Término (mes actual)', () => {
    const { el, cal, abrir } = crear();
    abrir();
    expect(el.querySelectorAll('app-calendario-mes').length).toBe(2);
    expect(cal('ini').querySelector('.encab strong')!.textContent).toBe('Inicio');
    expect(cal('fin').querySelector('.encab strong')!.textContent).toBe('Término');
    expect(cal('ini').querySelector('.encab .elegida')!.textContent).toBe('—');
    expect(cal('ini').querySelector('[data-vista="meses"]')!.textContent).toContain('Noviembre');
    expect(cal('fin').querySelector('[data-vista="meses"]')!.textContent).toContain('Diciembre');
    expect(cal('ini').querySelector('[role="group"]')!.getAttribute('aria-label')).toBe(
      'Calendario de inicio',
    );
    expect(cal('fin').querySelector('[role="group"]')!.getAttribute('aria-label')).toBe(
      'Calendario de término',
    );
  });

  it('con periodo puesto, cada calendario abre en el mes de su fecha', () => {
    const { cal, abrir } = crear({ inicio: '2024-03-05', fin: '2025-07-20' });
    abrir();
    expect(cal('ini').querySelector('[data-vista="meses"]')!.textContent).toContain('Marzo');
    expect(cal('ini').querySelector('[data-vista="anios"]')!.textContent).toContain('2024');
    expect(cal('fin').querySelector('[data-vista="meses"]')!.textContent).toContain('Julio');
    expect(cal('fin').querySelector('[data-vista="anios"]')!.textContent).toContain('2025');
    expect(cal('ini').querySelector('.encab .elegida')!.textContent).toBe('05/03/2024');
    expect(cal('fin').querySelector('.encab .elegida')!.textContent).toBe('20/07/2025');
  });

  it('muestra los botones Limpiar y Aplicar al pie, sin Cancelar', () => {
    const { el, q, abrir } = crear();
    abrir();
    const textos = Array.from(el.querySelectorAll('.acciones button')).map((b) =>
      b.textContent?.trim(),
    );
    expect(textos).toEqual(['Limpiar', 'Aplicar']);
    expect(q<HTMLButtonElement>('[data-accion="aplicar"]').disabled).toBe(true);
  });

  it('tocar los dos días no aplica hasta pulsar Aplicar', () => {
    const { c, clic, dia, nav, abrir, abierto } = crear();
    const emitir = vi.fn();
    c.rangoCambiado.subscribe(emitir);
    abrir();
    clic(dia('ini', '10 de noviembre de 2026'));
    nav('fin', 'Anterior');
    clic(dia('fin', '20 de noviembre de 2026'));
    expect(abierto()).toBe(true);
    expect(c.inicio()).toBe('');
    expect(c.fin()).toBe('');
    expect(emitir).not.toHaveBeenCalled();
  });

  it('Aplicar está deshabilitado con un solo día', () => {
    const { q, clic, dia, abrir } = crear();
    abrir();
    clic(dia('ini', '10 de noviembre de 2026'));
    expect(q<HTMLButtonElement>('[data-accion="aplicar"]').disabled).toBe(true);
  });

  it('Limpiar borra los borradores sin cerrar ni aplicar', () => {
    const { c, q, clic, dia, nav, abrir, limpiar, abierto } = crear();
    abrir();
    clic(dia('ini', '10 de noviembre de 2026'));
    nav('fin', 'Anterior');
    clic(dia('fin', '20 de noviembre de 2026'));
    expect(q<HTMLButtonElement>('[data-accion="aplicar"]').disabled).toBe(false);
    limpiar();
    expect(abierto()).toBe(true);
    expect(q('[data-cal="ini"] .encab .elegida').textContent).toBe('—');
    expect(q('[data-cal="fin"] .encab .elegida').textContent).toBe('—');
    expect(q<HTMLButtonElement>('[data-accion="aplicar"]').disabled).toBe(true);
    expect(c.inicio()).toBe('');
  });

  it('opcional: Limpiar y Aplicar con ambos vacíos quita el periodo', () => {
    const { c, el, q, abrir, limpiar, aplicar, abierto } = crear({
      requerido: false,
      inicio: '2026-01-01',
      fin: '2026-02-01',
    });
    const emitir = vi.fn();
    c.rangoCambiado.subscribe(emitir);
    abrir();
    limpiar();
    expect(q<HTMLButtonElement>('[data-accion="aplicar"]').disabled).toBe(false);
    aplicar();
    expect(abierto()).toBe(false);
    expect(c.inicio()).toBe('');
    expect(c.fin()).toBe('');
    expect(emitir).toHaveBeenCalledWith({ inicio: null, fin: null });
    expect(el.querySelector('.quitar')).toBeNull();
  });

  it('abre con aria-expanded y role dialog; Escape lo cierra sin aplicar', () => {
    const { q, abrir, c, dia, clic, abierto, escape } = crear();
    expect(q('.btn-calendario').getAttribute('aria-expanded')).toBe('false');
    abrir();
    expect(q('.btn-calendario').getAttribute('aria-expanded')).toBe('true');
    expect(q('.pop').getAttribute('role')).toBe('dialog');
    clic(dia('fin', '1 de diciembre de 2026'));
    escape();
    expect(abierto()).toBe(false);
    expect(c.inicio()).toBe('');
    expect(c.fin()).toBe('');
  });

  it('un clic fuera lo cierra sin aplicar', () => {
    const { fixture, abrir, abierto } = crear();
    abrir();
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    fixture.detectChanges();
    expect(abierto()).toBe(false);
  });

  it('día en Inicio y luego en Término y Aplicar: aplica y cierra', () => {
    const { c, q, clic, dia, nav, abrir, aplicar, abierto, campo } = crear();
    abrir();
    clic(dia('ini', '10 de noviembre de 2026'));
    expect(abierto()).toBe(true);
    expect(c.inicio()).toBe('');
    expect(q('[data-cal="ini"] .elegida').textContent).toBe('10/11/2026');
    nav('fin', 'Anterior');
    clic(dia('fin', '20 de noviembre de 2026'));
    aplicar();
    expect(abierto()).toBe(false);
    expect(c.inicio()).toBe('2026-11-10');
    expect(c.fin()).toBe('2026-11-20');
    expect(campo().value).toBe('10-11-2026 - 20-11-2026');
  });

  it('también aplica si primero se toca el Término y luego el Inicio', () => {
    const { c, clic, dia, nav, abrir, aplicar, abierto } = crear();
    abrir();
    nav('fin', 'Anterior');
    clic(dia('fin', '20 de noviembre de 2026'));
    expect(abierto()).toBe(true);
    clic(dia('ini', '10 de noviembre de 2026'));
    expect(abierto()).toBe(true);
    aplicar();
    expect(abierto()).toBe(false);
    expect(c.inicio()).toBe('2026-11-10');
    expect(c.fin()).toBe('2026-11-20');
  });

  it('«desde X hasta hoy»: inicio y luego tocar hoy en Término', () => {
    const { c, clic, dia, abrir, aplicar } = crear();
    abrir();
    clic(dia('ini', '3 de noviembre de 2026'));
    clic(dia('fin', '1 de diciembre de 2026'));
    aplicar();
    expect(c.inicio()).toBe('2026-11-03');
    expect(c.fin()).toBe('2026-12-01');
  });

  it('inicio y término el mismo día es válido', () => {
    const { c, clic, dia, nav, abrir, aplicar } = crear();
    abrir();
    clic(dia('ini', '30 de noviembre de 2026'));
    nav('fin', 'Anterior');
    clic(dia('fin', '30 de noviembre de 2026'));
    aplicar();
    expect(c.inicio()).toBe('2026-11-30');
    expect(c.fin()).toBe('2026-11-30');
  });

  it('con solo uno elegido, Escape descarta (sin periodo previo)', () => {
    const { c, clic, dia, abrir, abierto, escape } = crear();
    abrir();
    clic(dia('ini', '10 de noviembre de 2026'));
    escape();
    expect(abierto()).toBe(false);
    expect(c.inicio()).toBe('');
    expect(c.fin()).toBe('');
  });

  it('con periodo previo, cambiar solo uno y cerrar con Escape o clic fuera no aplica', () => {
    const { c, fixture, clic, dia, abrir, abierto, escape } = crear({
      inicio: '2026-01-01',
      fin: '2026-02-01',
    });
    const emitir = vi.fn();
    c.rangoCambiado.subscribe(emitir);
    abrir();
    clic(dia('ini', '10 de enero de 2026'));
    expect(abierto()).toBe(true);
    escape();
    expect(c.inicio()).toBe('2026-01-01');
    expect(c.fin()).toBe('2026-02-01');

    abrir();
    clic(dia('fin', '15 de febrero de 2026'));
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    fixture.detectChanges();
    expect(abierto()).toBe(false);
    expect(c.inicio()).toBe('2026-01-01');
    expect(c.fin()).toBe('2026-02-01');
    expect(emitir).not.toHaveBeenCalled();
  });

  it('con periodo previo, cambiar un día y pulsar Aplicar conserva el otro', () => {
    const { c, clic, dia, abrir, aplicar, abierto } = crear({
      inicio: '2026-01-01',
      fin: '2026-02-01',
    });
    abrir();
    clic(dia('ini', '5 de enero de 2026'));
    expect(abierto()).toBe(true);
    aplicar();
    expect(abierto()).toBe(false);
    expect(c.inicio()).toBe('2026-01-05');
    expect(c.fin()).toBe('2026-02-01');
  });

  it('el año y el mes solo navegan: no eligen ningún día ni aplican (Inicio)', () => {
    const { c, q, clic, dia, vista, anioBtn, abrir, abierto, cal } = crear();
    abrir();
    vista('ini', 'anios');
    const anios = Array.from(cal('ini').querySelectorAll('[data-cuerpo="anios"] button')).map((b) =>
      b.textContent?.trim(),
    );
    expect(anios).toEqual(['2021', '2022', '2023', '2024', '2025', '2026']);
    clic(anioBtn('ini', '2024'));
    clic(dia('ini', 'Marzo de 2024'));
    expect(q('[data-cal="ini"] .encab .elegida').textContent).toBe('—');
    expect(q('[data-cal="ini"] [data-vista="meses"]').textContent).toContain('Marzo');
    expect(q('[data-cal="ini"] .dia.ini')).toBeNull();
    expect(abierto()).toBe(true);
    expect(c.inicio()).toBe('');
    clic(dia('ini', '5 de marzo de 2024'));
    expect(q('[data-cal="ini"] .encab .elegida').textContent).toBe('05/03/2024');
    expect(abierto()).toBe(true);
  });

  it('el año y el mes solo navegan en Término y no tocan el Inicio', () => {
    const { c, q, clic, dia, vista, anioBtn, abrir, abierto } = crear();
    abrir();
    clic(dia('ini', '1 de noviembre de 2026'));
    vista('fin', 'anios');
    clic(anioBtn('fin', '2026'));
    clic(dia('fin', 'Noviembre de 2026'));
    expect(abierto()).toBe(true);
    expect(q('[data-cal="fin"] [data-vista="meses"]').textContent).toContain('Noviembre');
    expect(q('[data-cal="fin"] .dia.fin')).toBeNull();
    expect(q('[data-cal="fin"] .encab .elegida').textContent).toBe('—');
    expect(q('[data-cal="ini"] .encab .elegida').textContent).toBe('01/11/2026');
    expect(c.fin()).toBe('');
  });

  it('en Término se deshabilitan los días y meses anteriores al inicio', () => {
    const { clic, dia, nav, vista, cal, abrir } = crear();
    abrir();
    clic(dia('ini', '10 de noviembre de 2026'));
    nav('fin', 'Anterior');
    expect(dia('fin', '9 de noviembre de 2026').disabled).toBe(true);
    expect(dia('fin', '10 de noviembre de 2026').disabled).toBe(false);
    vista('fin', 'meses');
    const mes = (n: string) =>
      cal('fin').querySelector<HTMLButtonElement>(`button[aria-label="${n}"]`)!;
    expect(mes('Octubre de 2026').disabled).toBe(true);
    expect(mes('Noviembre de 2026').disabled).toBe(false);
    expect(mes('Diciembre de 2026').disabled).toBe(false);
  });

  it('en Inicio se deshabilitan los días y meses posteriores al término', () => {
    const { clic, dia, nav, vista, cal, abrir } = crear();
    abrir();
    nav('fin', 'Anterior');
    clic(dia('fin', '20 de noviembre de 2026'));
    expect(dia('ini', '21 de noviembre de 2026').disabled).toBe(true);
    expect(dia('ini', '20 de noviembre de 2026').disabled).toBe(false);
    vista('ini', 'meses');
    const mes = (n: string) =>
      cal('ini').querySelector<HTMLButtonElement>(`button[aria-label="${n}"]`)!;
    expect(mes('Diciembre de 2026').disabled).toBe(true);
    expect(mes('Noviembre de 2026').disabled).toBe(false);
  });

  it('marca el rango, el inicio, el término y hoy en ambos calendarios', () => {
    const { el, cal, abrir } = crear({ inicio: '2026-11-10', fin: '2026-12-01' });
    abrir();
    expect(cal('ini').querySelectorAll('.dia.en').length).toBe(20);
    expect(cal('ini').querySelector('.dia.ini')!.textContent?.trim()).toBe('10');
    expect(cal('fin').querySelector('.dia.fin')!.textContent?.trim()).toBe('1');
    expect(cal('fin').querySelector('.dia.hoy')!.textContent?.trim()).toBe('1');
    expect(el.querySelectorAll('.dia.ini').length).toBe(1);
  });

  it('los días posteriores a hoy están deshabilitados', () => {
    const { c, dia, abrir } = crear();
    abrir();
    expect(dia('fin', '1 de diciembre de 2026').disabled).toBe(false);
    expect(dia('fin', '2 de diciembre de 2026').disabled).toBe(true);
    expect(dia('fin', '31 de diciembre de 2026').disabled).toBe(true);
    expect(c.permitirFuturos()).toBe(false);
  });

  it('los meses de años futuros están deshabilitados', () => {
    const { el, clic, nav, vista, abrir } = crear();
    abrir();
    vista('fin', 'meses');
    nav('fin', 'Siguiente');
    const botones = el.querySelectorAll<HTMLButtonElement>(
      '[data-cal="fin"] [data-cuerpo="meses"] button',
    );
    expect(Array.from(botones).every((b) => b.disabled)).toBe(true);
    clic(botones[0]);
    expect(el.querySelector('[data-cal="fin"] [data-cuerpo="meses"]')).not.toBeNull();
  });

  it('con permitirFuturos habilita fechas posteriores a hoy y años hasta +5', () => {
    const { dia, vista, cal, abrir } = crear({ permitirFuturos: true });
    abrir();
    expect(dia('fin', '31 de diciembre de 2026').disabled).toBe(false);
    vista('fin', 'anios');
    const anios = Array.from(cal('fin').querySelectorAll('[data-cuerpo="anios"] button')).map((b) =>
      b.textContent?.trim(),
    );
    expect(anios[anios.length - 1]).toBe('2031');
  });

  it('respeta el año mínimo configurado', () => {
    const { cal, vista, abrir } = crear({ anioMinimo: 2024 });
    abrir();
    vista('ini', 'anios');
    const anios = Array.from(cal('ini').querySelectorAll('[data-cuerpo="anios"] button')).map((b) =>
      b.textContent?.trim(),
    );
    expect(anios).toEqual(['2024', '2025', '2026']);
  });

  it('febrero de 2024 (bisiesto) tiene 29 días y 2025 tiene 28', () => {
    const { cal, vista, anioBtn, clic, dia, abrir } = crear();
    abrir();
    vista('fin', 'anios');
    clic(anioBtn('fin', '2024'));
    clic(dia('fin', 'Febrero de 2024'));
    expect(cal('fin').querySelectorAll('.dia').length).toBe(29);
    vista('fin', 'anios');
    clic(anioBtn('fin', '2025'));
    clic(dia('fin', 'Febrero de 2025'));
    expect(cal('fin').querySelectorAll('.dia').length).toBe(28);
  });

  it('obligatorio: no muestra el botón para quitar el periodo', () => {
    const { el } = crear({ inicio: '2026-01-01', fin: '2026-02-01' });
    expect(el.querySelector('.quitar')).toBeNull();
  });

  it('opcional: × quita el periodo y emite vacío', () => {
    const { c, el, clic } = crear({ requerido: false, inicio: '2026-01-01', fin: '2026-02-01' });
    const emitir = vi.fn();
    c.rangoCambiado.subscribe(emitir);
    expect(el.querySelector('.etiqueta')!.textContent?.trim()).toBe('Periodo');
    clic('.quitar');
    expect(c.inicio()).toBe('');
    expect(c.fin()).toBe('');
    expect(emitir).toHaveBeenCalledWith({ inicio: null, fin: null });
    expect(el.querySelector('.quitar')).toBeNull();
  });

  it('emite rangoCambiado una sola vez, al pulsar Aplicar', () => {
    const { c, clic, dia, nav, abrir, aplicar } = crear();
    const emitir = vi.fn();
    c.rangoCambiado.subscribe(emitir);
    abrir();
    clic(dia('ini', '2 de noviembre de 2026'));
    expect(emitir).not.toHaveBeenCalled();
    nav('fin', 'Anterior');
    clic(dia('fin', '20 de noviembre de 2026'));
    expect(emitir).not.toHaveBeenCalled();
    aplicar();
    expect(emitir).toHaveBeenCalledTimes(1);
    expect(emitir).toHaveBeenCalledWith({ inicio: '2026-11-02', fin: '2026-11-20' });
  });

  it('aIso arma fechas locales sin desfase', () => {
    expect(aIso(2026, 0, 1)).toBe('2026-01-01');
    expect(aIso(2024, 1, 29)).toBe('2024-02-29');
  });

  describe('escritura a mano', () => {
    it('clic en el texto abre el calendario y lo tecleado se marca en él', () => {
      const { c, clic, campo, teclear, el } = crear({ permitirFuturos: true });
      clic(campo());
      expect(el.querySelector('.pop')).not.toBeNull();
      teclear('180826111226');
      expect(c['borradorInicio']()).toBe('2026-08-18');
      expect(c['borradorFin']()).toBe('2026-12-11');
      expect(el.querySelector('.pop')).not.toBeNull();
    });

    it('«18-08-26 11-12-26» + Enter aplica y emite rangoCambiado', () => {
      const { c, pegar, enter, campo } = crear({ permitirFuturos: true });
      const emitir = vi.fn();
      c.rangoCambiado.subscribe(emitir);
      pegar('18-08-26 11-12-26');
      expect(c.inicio()).toBe('');
      enter();
      expect(c.inicio()).toBe('2026-08-18');
      expect(c.fin()).toBe('2026-12-11');
      expect(emitir).toHaveBeenCalledTimes(1);
      expect(emitir).toHaveBeenCalledWith({ inicio: '2026-08-18', fin: '2026-12-11' });
      expect(campo().value).toBe('18-08-2026 - 11-12-2026');
    });

    it('acepta «18/08/2026 - 11/12/2026» y «18082026 11122026» al salir', () => {
      const a = crear({ permitirFuturos: true });
      a.pegar('18/08/2026 - 11/12/2026');
      a.salir();
      expect(a.c.inicio()).toBe('2026-08-18');
      expect(a.c.fin()).toBe('2026-12-11');

      const b = crear({ permitirFuturos: true });
      b.pegar('18082026 11122026');
      b.salir();
      expect(b.c.inicio()).toBe('2026-08-18');
      expect(b.c.fin()).toBe('2026-12-11');
    });

    it('máscara: «180826111226» continuo queda «18-08-26 - 11-12-26» y se aplica', () => {
      const { c, teclear, campo, salir } = crear({ permitirFuturos: true });
      teclear('180826');
      expect(campo().value).toBe('18-08-26 - ');
      teclear('111226');
      expect(campo().value).toBe('18-08-26 - 11-12-26');
      salir();
      expect(c.inicio()).toBe('2026-08-18');
      expect(c.fin()).toBe('2026-12-11');
    });

    it('Retroceso quita el « - » automático junto con el dígito', () => {
      const { teclear, borrar, campo } = crear();
      teclear('1808261');
      expect(campo().value).toBe('18-08-26 - 1');
      borrar();
      expect(campo().value).toBe('18-08-26');
      borrar();
      expect(campo().value).toBe('18-08-2');
    });

    it('texto inválido muestra error, conserva el periodo y no emite', () => {
      const { c, pegar, salir, error, campo } = crear({
        inicio: '2026-01-01',
        fin: '2026-02-01',
      });
      const emitir = vi.fn();
      c.rangoCambiado.subscribe(emitir);
      pegar('18-08');
      salir();
      expect(error()).toContain('Periodo no válido');
      expect(campo().getAttribute('aria-invalid')).toBe('true');
      expect(c.inicio()).toBe('2026-01-01');
      expect(c.fin()).toBe('2026-02-01');
      expect(emitir).not.toHaveBeenCalled();
    });

    it('un solo extremo escrito es inválido', () => {
      const { c, pegar, salir, error } = crear();
      pegar('18-08-26');
      salir();
      expect(error()).toContain('Periodo no válido');
      expect(c.inicio()).toBe('');
    });

    it('término antes del inicio se rechaza', () => {
      const { c, pegar, salir, error } = crear();
      const emitir = vi.fn();
      c.rangoCambiado.subscribe(emitir);
      pegar('11-12-26 18-08-26');
      salir();
      expect(error()).toBe('El término no puede ser antes del inicio');
      expect(c.inicio()).toBe('');
      expect(emitir).not.toHaveBeenCalled();
    });

    it('fecha futura se rechaza sin permitirFuturos y se acepta con él', () => {
      const a = crear();
      a.pegar('01-11-26 15-12-26');
      a.salir();
      expect(a.error()).toBe('No se permiten fechas futuras');
      expect(a.c.fin()).toBe('');

      const b = crear({ permitirFuturos: true });
      b.pegar('01-11-26 15-12-26');
      b.salir();
      expect(b.error()).toBeNull();
      expect(b.c.fin()).toBe('2026-12-15');
    });

    it('rechaza fechas anteriores al año mínimo', () => {
      const { c, pegar, salir, error } = crear({ anioMinimo: 2024 });
      pegar('01-01-23 01-02-26');
      salir();
      expect(error()).not.toBeNull();
      expect(c.inicio()).toBe('');
    });

    it('vacío al salir: opcional quita el periodo; requerido lo restaura', () => {
      const a = crear({ requerido: false, inicio: '2026-01-01', fin: '2026-02-01' });
      const emitir = vi.fn();
      a.c.rangoCambiado.subscribe(emitir);
      a.pegar('');
      a.salir();
      expect(a.c.inicio()).toBe('');
      expect(emitir).toHaveBeenCalledWith({ inicio: null, fin: null });

      const b = crear({ inicio: '2026-01-01', fin: '2026-02-01' });
      b.pegar('');
      b.salir();
      expect(b.c.inicio()).toBe('2026-01-01');
      expect(b.campo().value).toBe('01-01-2026 - 01-02-2026');
    });

    it('lo escrito queda preseleccionado al abrir el calendario', () => {
      const { pegar, enter, abrir, cal } = crear();
      pegar('18-08-26 11-10-26');
      enter();
      abrir();
      expect(cal('ini').querySelector('.encab .elegida')!.textContent).toBe('18/08/2026');
      expect(cal('fin').querySelector('.encab .elegida')!.textContent).toBe('11/10/2026');
    });
  });

  describe('ControlValueAccessor', () => {
    const montar = () => {
      const fixture = TestBed.createComponent(Anfitrion);
      fixture.detectChanges();
      const el: HTMLElement = fixture.nativeElement;
      const clic = (b: HTMLElement) => {
        b.click();
        fixture.detectChanges();
      };
      const dia = (cual: Cual, e: string) =>
        el.querySelector<HTMLButtonElement>(`[data-cal="${cual}"] button[aria-label="${e}"]`)!;
      return { fixture, el, c: fixture.componentInstance, clic, dia };
    };

    it('writeValue muestra el valor del control', () => {
      const { fixture, el, c } = montar();
      c.control.setValue({ inicio: '2026-03-01', fin: '2026-03-31' });
      fixture.detectChanges();
      expect(el.querySelector<HTMLInputElement>('input.entrada')!.value).toBe(
        '01-03-2026 - 31-03-2026',
      );
    });

    it('elegir los dos días y pulsar Aplicar actualiza el control y lo marca como tocado', () => {
      const { el, c, clic, dia } = montar();
      clic(el.querySelector<HTMLButtonElement>('.btn-calendario')!);
      clic(dia('ini', '3 de noviembre de 2026'));
      expect(c.control.value).toEqual({ inicio: null, fin: null });
      clic(el.querySelector<HTMLButtonElement>('[data-cal="fin"] button[aria-label="Anterior"]')!);
      clic(dia('fin', '10 de noviembre de 2026'));
      expect(c.control.value).toEqual({ inicio: null, fin: null });
      clic(el.querySelector<HTMLButtonElement>('[data-accion="aplicar"]')!);
      expect(c.control.value).toEqual({ inicio: '2026-11-03', fin: '2026-11-10' });
      expect(c.control.touched).toBe(true);
    });

    it('deshabilitado no abre el calendario', () => {
      const { fixture, el, c } = montar();
      c.control.disable();
      fixture.detectChanges();
      const boton = el.querySelector<HTMLButtonElement>('.btn-calendario')!;
      expect(boton.disabled).toBe(true);
      expect(el.querySelector<HTMLInputElement>('input.entrada')!.disabled).toBe(true);
      boton.click();
      fixture.detectChanges();
      expect(el.querySelector('.pop')).toBeNull();
    });
  });
});
