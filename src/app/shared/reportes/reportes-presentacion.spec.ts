import { FilaReporte } from '../../core/services/fila-reporte';
import {
  adscripcionCompleta,
  adscripcionSecundaria,
  detalleTarjetaReporte,
  envioFila,
  movimientoFila,
  estatusVisual,
  filtrarFilas,
  nombreFila,
  ordenarFilas,
} from './reportes-presentacion';

const fila = (extra: Partial<FilaReporte> = {}): FilaReporte => ({
  id: 1,
  servidorId: 10,
  nombre: 'Ana',
  primerApellido: 'Ruiz',
  segundoApellido: 'Gómez',
  curp: 'RUGA800101MMCXXX01',
  cargo: 'Jefa de Unidad',
  dependencia: 'Secretaría General',
  direccion: 'Dirección de Apoyo',
  departamento: 'Departamento X',
  tipoMovimientoId: 1,
  tipoMovimiento: 'INGRESO',
  fechaDeclaracion: '2026-01-15',
  fechaEnvio: null,
  estatus: 'OMISO',
  ...extra,
});

describe('reportes-presentacion', () => {
  it('nombre completo, en mayúsculas si se pide y sin huecos', () => {
    expect(nombreFila(fila())).toBe('Ana Ruiz Gómez');
    expect(nombreFila(fila(), true)).toBe('ANA RUIZ GÓMEZ');
    expect(nombreFila(fila({ segundoApellido: null }))).toBe('Ana Ruiz');
  });

  it('debajo de la dependencia va dirección · departamento y el cargo; todo junto en la ayuda', () => {
    expect(adscripcionSecundaria(fila())).toBe(
      'Dirección de Apoyo · Departamento X\nJefa de Unidad',
    );
    expect(adscripcionSecundaria(fila({ departamento: '' }), true)).toBe(
      'DIRECCIÓN DE APOYO\nJEFA DE UNIDAD',
    );
    expect(adscripcionCompleta(fila())).toBe(
      'Secretaría General · Dirección de Apoyo · Departamento X',
    );
    expect(adscripcionCompleta(fila({ departamento: '' }), true)).toBe(
      'SECRETARÍA GENERAL · DIRECCIÓN DE APOYO',
    );
  });

  it('columna Envío: «Enviada el …» o «Sin envío»', () => {
    expect(envioFila(fila())).toBe('Sin envío');
    expect(envioFila(fila({ fechaEnvio: '2026-03-05' }))).toBe('Enviada el 5 mar 2026');
  });

  it('tipo y fecha de movimiento, y detalle de las tarjetas', () => {
    expect(movimientoFila(fila())).toBe('INGRESO · 15 ene 2026');
    expect(detalleTarjetaReporte(fila())).toBe(
      'Secretaría General · Jefa de Unidad · INGRESO · 15 ene 2026 · Sin envío',
    );
  });

  it('etiqueta de color por estatus', () => {
    expect(estatusVisual(fila())).toEqual({ texto: 'OMISO', tono: 'error' });
    expect(estatusVisual(fila({ estatus: 'ENVIO EXTEMPORANEO' }))).toEqual({
      texto: 'ENVIO EXTEMPORANEO',
      tono: 'aviso',
    });
    expect(estatusVisual(fila({ estatus: 'EN TIEMPO' }))).toEqual({
      texto: 'EN TIEMPO',
      tono: 'ok',
    });
  });

  it('busca sin acentos ni mayúsculas, con todas las palabras', () => {
    const filas = [
      fila(),
      fila({ id: 2, nombre: 'Luis', cargo: 'Analista', estatus: 'EN TIEMPO' }),
    ];
    expect(filtrarFilas(filas, '').length).toBe(2);
    expect(filtrarFilas(filas, 'LUIS gomez').map((f) => f.id)).toEqual([2]);
    expect(filtrarFilas(filas, 'en tiempo').map((f) => f.id)).toEqual([2]);
    expect(filtrarFilas(filas, 'secretaria general').length).toBe(2);
    expect(filtrarFilas(filas, 'zzz')).toEqual([]);
    expect(filtrarFilas(filas, 'sin envio 15 ene 2026').length).toBe(2);
    expect(filtrarFilas([fila({ fechaEnvio: '2026-03-05' })], 'enviada el 5 mar').length).toBe(1);
  });

  it('ordena por columna sin alterar el arreglo original', () => {
    const filas = [
      fila({ id: 1, nombre: 'Zoe' }),
      fila({ id: 2, nombre: 'Ana' }),
      fila({ id: 3, nombre: 'Mario' }),
    ];
    expect(ordenarFilas(filas, { clave: 'nombre', direccion: 'asc' }).map((f) => f.id)).toEqual([
      2, 3, 1,
    ]);
    expect(ordenarFilas(filas, { clave: 'nombre', direccion: 'desc' }).map((f) => f.id)).toEqual([
      1, 3, 2,
    ]);
    expect(ordenarFilas(filas, null)).toBe(filas);
    expect(filas.map((f) => f.id)).toEqual([1, 2, 3]);
  });
});
