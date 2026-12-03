import {
  catalogosVacios,
  etiquetaCampo,
  fechaDdMmAaaa,
  idsDeCatalogo,
  traducirValor,
} from './campos-auditoria';

describe('etiquetaCampo', () => {
  it('usa el diccionario', () => {
    expect(etiquetaCampo('nivel_cargo')).toBe('Nivel del cargo');
    expect(etiquetaCampo('tipo_dependencia')).toBe('Dependencia');
    expect(etiquetaCampo('motivo_no_obligado_id')).toBe(
      'Motivo de no obligación',
    );
  });
  it('un campo desconocido se arma desde su nombre de columna', () => {
    expect(etiquetaCampo('fecha_algo_nuevo')).toBe('Fecha algo nuevo');
    expect(etiquetaCampo('cosa_id')).toBe('Cosa');
  });
});

describe('traducirValor', () => {
  const catalogos = catalogosVacios();
  catalogos.dependencia.set(2, 'SECRETARÍA DE FINANZAS');
  catalogos.tipoMovimiento.set(1, 'INICIAL (INGRESO)');
  catalogos.motivo.set(1, 'DEFUNCIÓN');

  it('booleanos y 1/0 son Sí/No', () => {
    expect(traducirValor('obligado', 1, catalogos)).toBe('Sí');
    expect(traducirValor('obligado', '0', catalogos)).toBe('No');
    expect(traducirValor('presenta_version_larga', true, catalogos)).toBe('Sí');
    expect(traducirValor('presenta_version_larga', false, catalogos)).toBe(
      'No',
    );
  });
  it('honorarios usa el id de respuestas (1 Sí, 2 No)', () => {
    expect(traducirValor('honorarios', 2, catalogos)).toBe('No');
    expect(traducirValor('honorarios', 1, catalogos)).toBe('Sí');
  });
  it('ids de catálogo se traducen a su nombre', () => {
    expect(traducirValor('tipo_dependencia', 2, catalogos)).toBe(
      'SECRETARÍA DE FINANZAS',
    );
    expect(traducirValor('tipo_movimiento_id', '1', catalogos)).toBe(
      'INICIAL (INGRESO)',
    );
    expect(traducirValor('motivo_no_obligado_id', '1', catalogos)).toBe(
      'DEFUNCIÓN',
    );
  });
  it('un id que no está en el catálogo se muestra como clave', () => {
    expect(traducirValor('tipo_direccion', 99, catalogos)).toBe('Clave 99');
  });
  it('fechas dd/mm/aaaa', () => {
    expect(traducirValor('fecha_inicio', '2026-11-01', catalogos)).toBe(
      '01/11/2026',
    );
    expect(fechaDdMmAaaa('2026-11-01T00:00:00.000Z')).toBe('01/11/2026');
    expect(fechaDdMmAaaa('sin fecha')).toBe('sin fecha');
  });
  it('vacíos son «Sin dato» y el texto se recorta', () => {
    expect(traducirValor('cargo', null, catalogos)).toBe('Sin dato');
    expect(traducirValor('cargo', '', catalogos)).toBe('Sin dato');
    expect(traducirValor('nivel_cargo', ' 14-3 ', catalogos)).toBe('14-3');
  });
});

describe('idsDeCatalogo', () => {
  it('junta los ids por catálogo sin repetir', () => {
    const ids = idsDeCatalogo([
      { tipo_dependencia: 2, cargo: 'X' },
      { tipo_dependencia: '2', tipo_direccion: 5, motivo_no_obligado_id: null },
    ]);
    expect(ids.dependencia).toEqual([2]);
    expect(ids.direccion).toEqual([5]);
    expect(ids.motivo).toEqual([]);
  });
});
