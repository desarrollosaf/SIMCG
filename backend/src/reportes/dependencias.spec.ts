import { DeclaracionConteo, contarPorDependencia } from './dependencias';

const INICIO = '2026-01-01';
const FIN = '2026-06-30';

// Servidores 1 y 2 en la dependencia 10; el 3 en la 20.
const dependenciaDe = new Map([
  [1, 10],
  [2, 10],
  [3, 20],
]);

const decl = (
  id: number,
  servidorPublicoId: number,
  tipoMovimientoId: number,
  fechaDeclaracion: string,
  fechaEnvio: string | null = null,
): DeclaracionConteo => ({
  id,
  servidorPublicoId,
  tipoMovimientoId,
  fechaDeclaracion,
  fechaEnvio,
});

const contar = (declaraciones: DeclaracionConteo[]) =>
  contarPorDependencia(dependenciaDe, declaraciones, INICIO, FIN);

describe('contarPorDependencia', () => {
  it('cuenta enviados por fecha de envío y sin envío por fecha de declaración', () => {
    const r = contar([
      decl(1, 1, 1, '2025-11-01', '2026-02-01'), // enviada en rango (declarada antes)
      decl(2, 2, 1, '2026-03-01'), // sin envío en rango
      decl(3, 3, 1, '2026-04-01'), // sin envío en rango, otra dependencia
    ]);
    expect(r.get('10:1')).toEqual({ enviado: 1, sinEnvio: 1 });
    expect(r.get('20:1')).toEqual({ enviado: 0, sinEnvio: 1 });
  });

  it('ignora lo que cae fuera del rango (límites incluidos)', () => {
    const r = contar([
      decl(1, 1, 1, '2026-01-01'), // sin envío, primer día: cuenta
      decl(2, 2, 1, '2026-06-30'), // sin envío, último día: cuenta
      decl(3, 3, 1, '2025-12-31'), // sin envío, fuera
      decl(4, 1, 3, '2025-01-01', '2026-07-01'), // enviada fuera de rango
    ]);
    expect(r.get('10:1')).toEqual({ enviado: 0, sinEnvio: 2 });
    expect(r.has('20:1')).toBe(false);
    expect(r.has('10:3')).toBe(false);
  });

  it('una declaración enviada no cuenta como sin envío aunque su fecha esté en el rango', () => {
    const r = contar([decl(1, 1, 1, '2026-02-01', '2026-02-10')]);
    expect(r.get('10:1')).toEqual({ enviado: 1, sinEnvio: 0 });
  });

  it('enviado: un servidor cuenta una vez por movimiento aunque tenga varias enviadas', () => {
    const r = contar([
      decl(7, 1, 3, '2026-03-01', '2026-03-05'),
      decl(8, 1, 3, '2026-04-01', '2026-04-05'), // misma persona y movimiento: no suma
      decl(2, 1, 1, '2026-01-10', '2026-01-12'),
      decl(9, 2, 3, '2026-04-01', '2026-04-02'),
    ]);
    expect(r.get('10:1')).toEqual({ enviado: 1, sinEnvio: 0 });
    expect(r.get('10:3')).toEqual({ enviado: 2, sinEnvio: 0 });
  });

  it('cada movimiento cuenta lo mismo solo que junto con los demás', () => {
    const todas = [
      decl(1, 1, 1, '2026-01-01', '2026-01-02'),
      decl(2, 1, 3, '2026-02-01', '2026-02-02'),
      decl(3, 2, 3, '2026-02-01', '2026-02-03'),
    ];
    const juntas = contar(todas);
    for (const m of [1, 3]) {
      const sola = contar(todas.filter((d) => d.tipoMovimientoId === m));
      expect(sola.get(`10:${m}`)).toEqual(juntas.get(`10:${m}`));
    }
  });

  it('el resultado no depende del orden en que llegan las filas', () => {
    const filas = [
      decl(5, 1, 4, '2026-05-01', '2026-05-02'),
      decl(1, 1, 2, '2026-01-01', '2026-01-02'),
    ];
    expect(contar([...filas].reverse())).toEqual(contar(filas));
  });

  it('una enviada fuera del rango no cuenta; la que está en rango sí', () => {
    const r = contar([
      decl(1, 1, 1, '2025-01-01', '2025-01-05'), // fuera del rango
      decl(2, 1, 3, '2026-02-01', '2026-02-05'),
    ]);
    expect(r.get('10:3')).toEqual({ enviado: 1, sinEnvio: 0 });
    expect(r.has('10:1')).toBe(false);
  });

  it('sin envío cuenta declaraciones, no servidores', () => {
    const r = contar([
      decl(1, 1, 3, '2026-02-01'),
      decl(2, 1, 3, '2026-03-01'),
    ]);
    expect(r.get('10:3')).toEqual({ enviado: 0, sinEnvio: 2 });
  });

  it('descarta servidores que no son de la consulta', () => {
    const r = contar([
      decl(1, 99, 1, '2026-02-01'),
      decl(2, 99, 1, '2026-02-01', '2026-02-02'),
    ]);
    expect(r.size).toBe(0);
  });
});
