import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { ServidoresPagina, ServidoresService } from '../../../core/services/servidores.service';
import { BuscadorServidores } from './buscador-servidores';

describe('BuscadorServidores', () => {
  let fixture: ComponentFixture<BuscadorServidores>;
  let listar: ReturnType<typeof vi.fn>;
  let navegar: ReturnType<typeof vi.spyOn>;
  let el: HTMLElement;
  let input: HTMLInputElement;

  const pagina = (nombre: string, total = 1): ServidoresPagina =>
    ({
      total,
      filas: [{ id: 7, nombre, curp: 'ABCD010101HDFXXX01', dependencia: 'Secretaría de Obras' }],
    }) as ServidoresPagina;

  function escribir(valor: string): void {
    input.focus();
    input.dispatchEvent(new Event('focus'));
    input.value = valor;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function tecla(key: string): void {
    input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    fixture.detectChanges();
  }

  beforeEach(() => {
    vi.useFakeTimers();
    listar = vi.fn().mockReturnValue(of(pagina('Juan Pérez')));
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: ServidoresService, useValue: { listar } }],
    });
    const router = TestBed.inject(Router);
    navegar = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(BuscadorServidores);
    fixture.detectChanges();
    el = fixture.nativeElement;
    input = el.querySelector('input')!;
  });

  afterEach(() => vi.useRealTimers());

  it('es un combobox accesible, siempre visible', () => {
    expect(input.getAttribute('role')).toBe('combobox');
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(input.getAttribute('aria-label')).toBe('Buscar servidor público por nombre o CURP');
    expect(input.maxLength).toBe(100);
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });

  it('con menos de 3 caracteres avisa y no consulta', () => {
    escribir('ju');
    vi.advanceTimersByTime(300);
    fixture.detectChanges();
    expect(listar).not.toHaveBeenCalled();
    expect(el.textContent).toContain('Escribe al menos 3 caracteres');
  });

  it('consulta con debounce de 300 ms, resalta cada palabra y muestra CURP y dependencia', () => {
    escribir('jua obras');
    expect(listar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(299);
    expect(listar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(listar).toHaveBeenCalledTimes(1);
    expect(listar.mock.lastCall![0].limite).toBe(6);
    expect(listar.mock.lastCall![0].buscar).toBe('jua obras');
    const opcion = el.querySelector('[role="option"]')!;
    expect(opcion.textContent).toContain('ABCD010101HDFXXX01');
    expect(opcion.textContent).toContain('·');
    const marcas = Array.from(opcion.querySelectorAll('mark')).map((m) => m.textContent);
    expect(marcas).toEqual(['Jua', 'Obras']);
  });

  it('cargando se activa al escribir y muestra el esqueleto con aviso para lectores', () => {
    listar.mockReturnValue(new Subject<ServidoresPagina>());
    escribir('abc');
    expect(el.querySelector('.barra')!.classList).toContain('busca');
    expect(el.querySelectorAll('.esq').length).toBe(3);
    expect(el.querySelector('[role="status"]')!.textContent).toContain(
      'Buscando servidores públicos',
    );
    vi.advanceTimersByTime(300);
    fixture.detectChanges();
    expect(el.querySelector('.barra')!.classList).toContain('busca');
  });

  it('borrar el texto apaga la carga', () => {
    listar.mockReturnValue(new Subject<ServidoresPagina>());
    escribir('abc');
    escribir('');
    expect(el.querySelector('.barra')!.classList).not.toContain('busca');
  });

  it('descarta respuestas de consultas obsoletas', () => {
    const primera = new Subject<ServidoresPagina>();
    listar.mockReturnValueOnce(primera).mockReturnValueOnce(of(pagina('Segundo Resultado')));
    escribir('abc');
    vi.advanceTimersByTime(300);
    escribir('abcd');
    vi.advanceTimersByTime(300);
    primera.next(pagina('Obsoleto'));
    fixture.detectChanges();
    expect(el.textContent).not.toContain('Obsoleto');
    expect(el.textContent).toContain('Segundo');
  });

  it('distingue "Sin resultados" de un error de búsqueda', () => {
    listar.mockReturnValueOnce(of({ total: 0, filas: [] }));
    escribir('zzzz');
    vi.advanceTimersByTime(300);
    fixture.detectChanges();
    expect(el.textContent).toContain('Sin resultados');

    listar.mockReturnValueOnce(throwError(() => new Error('falla')));
    escribir('yyyy');
    vi.advanceTimersByTime(300);
    fixture.detectChanges();
    expect(el.textContent).toContain('No se pudo buscar. Intenta de nuevo.');
    expect(el.textContent).not.toContain('Sin resultados');
    expect(el.querySelector('.barra')!.classList).not.toContain('busca');
  });

  it('si hay más resultados ofrece verlos todos en el listado', () => {
    listar.mockReturnValue(of(pagina('Juan Pérez', 25)));
    escribir('juan');
    vi.advanceTimersByTime(300);
    fixture.detectChanges();
    const mas = el.querySelector<HTMLButtonElement>('button.mas')!;
    expect(mas.textContent).toContain('Ver los 25 resultados');
    mas.click();
    expect(navegar).toHaveBeenCalledWith(['/padron/servidores'], {
      queryParams: { buscar: 'juan' },
    });
  });

  it('la lupa lleva al listado con ≥3 caracteres y si no enfoca el campo', () => {
    const lupa = el.querySelector<HTMLButtonElement>('button.bs-lupa')!;
    expect(lupa.getAttribute('aria-label')).toBe('Buscar');
    lupa.click();
    expect(navegar).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(input);
    escribir('maria');
    lupa.click();
    expect(navegar).toHaveBeenCalledWith(['/padron/servidores'], {
      queryParams: { buscar: 'maria' },
    });
  });

  it('Enter busca en el padrón al servidor público seleccionado', () => {
    escribir('juan');
    vi.advanceTimersByTime(300);
    fixture.detectChanges();
    expect(input.getAttribute('aria-activedescendant')).toBe('bs-srv-7');
    tecla('ArrowDown');
    tecla('ArrowUp');
    tecla('Enter');
    expect(navegar).toHaveBeenCalledWith(['/padron/servidores'], {
      queryParams: { buscar: 'Juan Pérez' },
    });
  });

  it('Enter sin resultados o cargando no hace nada', () => {
    listar.mockReturnValue(new Subject<ServidoresPagina>());
    escribir('juan');
    tecla('Enter');
    vi.advanceTimersByTime(300);
    tecla('Enter');
    expect(navegar).not.toHaveBeenCalled();
  });

  it('clic en una opción la busca en el padrón', () => {
    escribir('juan');
    vi.advanceTimersByTime(300);
    fixture.detectChanges();
    el.querySelector<HTMLElement>('[role="option"]')!.click();
    expect(navegar).toHaveBeenCalledWith(['/padron/servidores'], {
      queryParams: { buscar: 'Juan Pérez' },
    });
  });

  it('Escape limpia el texto y conserva el foco', () => {
    escribir('juan');
    tecla('Escape');
    expect(input.value).toBe('');
    expect(el.querySelector('[role="listbox"]')).toBeNull();
    expect(document.activeElement).toBe(input);
  });

  it('perder el foco cierra el panel', () => {
    escribir('juan');
    expect(el.querySelector('[role="listbox"]')).toBeTruthy();
    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
    expect(el.querySelector('[role="listbox"]')).toBeNull();
  });

  it('Ctrl+K enfoca y selecciona el campo', () => {
    input.value = 'abc';
    input.dispatchEvent(new Event('input'));
    input.blur();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }));
    expect(document.activeElement).toBe(input);
  });
});
