import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { crearTablaLocal } from './tabla-local';

describe('crearTablaLocal', () => {
  const crear = (filas: { n: string }[]) =>
    TestBed.runInInjectionContext(() =>
      crearTablaLocal<{ n: string }, 'asc' | 'desc'>({
        filas: signal(filas),
        filtrar: (f, texto) => f.filter((x) => x.n.includes(texto)),
        ordenar: (f, o) => (o === 'desc' ? [...f].reverse() : f),
        tamanos: [2, 5],
      }),
    );

  it('pagina, filtra y ordena en el navegador', () => {
    const t = crear([{ n: 'a' }, { n: 'b' }, { n: 'ab' }]);
    expect(t.total()).toBe(3);
    expect(t.filasPagina().length).toBe(2);
    t.pagina.set(1);
    expect(t.filasPagina().length).toBe(1);
    t.ordenar('desc');
    expect(t.pagina()).toBe(0);
    expect(t.filtradas()[0].n).toBe('ab');
    t.textoBusqueda.set('b');
    expect(t.total()).toBe(2);
  });

  it('cambiar el límite y reiniciar vuelven a la primera página', () => {
    const t = crear([{ n: 'a' }, { n: 'b' }, { n: 'c' }]);
    t.pagina.set(1);
    t.cambiarLimite(5);
    expect(t.pagina()).toBe(0);
    expect(t.limite()).toBe(5);
    t.textoBusqueda.set('a');
    t.reiniciar();
    expect(t.textoBusqueda()).toBe('');
  });
});
