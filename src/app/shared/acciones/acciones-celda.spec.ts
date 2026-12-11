import { TestBed } from '@angular/core/testing';
import { AccionFila, AccionesCelda, AccionesCeldaParams, columnaAcciones } from './acciones-celda';

interface Fila {
  id: number;
  activo: boolean;
}

describe('AccionesCelda', () => {
  const editar = vi.fn();
  const baja = vi.fn();

  const acciones: AccionFila<Fila>[] = [
    { etiqueta: 'Baja', icono: 'basura', peligro: true, visible: (f) => f.activo, ejecutar: baja },
    { etiqueta: 'Editar', icono: 'editar', ejecutar: editar },
  ];

  const crear = (fila: Fila, lista = acciones) => {
    const fixture = TestBed.createComponent(AccionesCelda<Fila>);
    fixture.componentInstance.agInit({
      data: fila,
      acciones: lista,
    } as unknown as AccionesCeldaParams<Fila>);
    fixture.detectChanges();
    return fixture;
  };

  const etiquetas = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('button')).map((b) => b.getAttribute('aria-label'));

  beforeEach(() => vi.clearAllMocks());

  it('muestra un botón por acción visible, con las peligrosas al final', () => {
    const fixture = crear({ id: 2, activo: true });
    expect(etiquetas(fixture.nativeElement)).toEqual(['Editar', 'Baja']);

    const botones = fixture.nativeElement.querySelectorAll('button');
    expect(botones[0].getAttribute('title')).toBe('Editar');
    botones[1].click();
    expect(baja).toHaveBeenCalledWith({ id: 2, activo: true });
    expect(editar).not.toHaveBeenCalled();
  });

  it('oculta las acciones cuya visibilidad es false para la fila', () => {
    const fixture = crear({ id: 3, activo: false });
    expect(etiquetas(fixture.nativeElement)).toEqual(['Editar']);
  });

  it('sin acciones visibles no dibuja botones', () => {
    const fixture = crear({ id: 4, activo: false }, [acciones[0]]);
    expect(fixture.nativeElement.querySelectorAll('button').length).toBe(0);
  });

  it('refresh reevalúa la visibilidad con la nueva fila', () => {
    const fixture = crear({ id: 5, activo: false }, [acciones[0]]);
    expect(fixture.nativeElement.querySelectorAll('button').length).toBe(0);

    fixture.componentInstance.refresh({
      data: { id: 5, activo: true },
      acciones: [acciones[0]],
    } as unknown as AccionesCeldaParams<Fila>);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('button').length).toBe(1);
  });

  it('la columna crece con el número de acciones', () => {
    expect(columnaAcciones([acciones[1]]).width).toBe(96);
    expect(columnaAcciones(acciones).width).toBe(2 * 38 + 6 + 28);
    expect(columnaAcciones([...acciones, acciones[1]]).width).toBe(3 * 38 + 2 * 6 + 28);
  });
});
