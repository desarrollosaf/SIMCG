import { ordenarPorNombre } from './general';

describe('ordenarPorNombre', () => {
  const fila = (nombre: string, primerApellido = '', segundoApellido = '') => ({
    nombre,
    primerApellido,
    segundoApellido,
  });

  it('ordena alfabéticamente por nombre sin que los acentos desordenen', () => {
    const filas = [fila('ÁNGEL'), fila('BEATRIZ'), fila('ANA'), fila('ÉRIKA')];
    expect(ordenarPorNombre(filas).map((f) => f.nombre)).toEqual([
      'ANA',
      'ÁNGEL',
      'BEATRIZ',
      'ÉRIKA',
    ]);
  });

  it('desempata por primer y segundo apellido', () => {
    const filas = [
      fila('ANA', 'RUIZ', 'ZAMORA'),
      fila('ANA', 'RUIZ', 'ÁVILA'),
      fila('ANA', 'LÓPEZ', 'PÉREZ'),
    ];
    expect(
      ordenarPorNombre(filas).map(
        (f) => `${f.primerApellido} ${f.segundoApellido}`,
      ),
    ).toEqual(['LÓPEZ PÉREZ', 'RUIZ ÁVILA', 'RUIZ ZAMORA']);
  });

  it('no modifica el arreglo original y es estable', () => {
    const a = { ...fila('ANA'), id: 1 };
    const b = { ...fila('ANA'), id: 2 };
    const original = [fila('ZOE'), b, a];
    const orden = ordenarPorNombre(original);
    expect(original[0].nombre).toBe('ZOE');
    expect(orden.slice(0, 2)).toEqual([b, a]);
  });
});
