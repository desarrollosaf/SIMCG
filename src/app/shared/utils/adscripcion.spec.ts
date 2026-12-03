import { adscripcionTexto, direccionDepartamento, subAdscripcion } from './adscripcion';

describe('adscripcion', () => {
  it('une dirección y departamento sin las partes vacías', () => {
    expect(direccionDepartamento('Dirección de Finanzas', 'Nómina')).toBe(
      'Dirección de Finanzas · Nómina',
    );
    expect(direccionDepartamento('Dirección de Finanzas', ' ')).toBe('Dirección de Finanzas');
    expect(direccionDepartamento(null, undefined)).toBe('');
  });

  it('pone el cargo en una segunda línea', () => {
    expect(subAdscripcion('Dir', 'Depto', 'Jefa')).toBe('Dir · Depto\nJefa');
    expect(subAdscripcion(null, null, 'Jefa')).toBe('Jefa');
    expect(subAdscripcion('Dir', null)).toBe('Dir');
  });

  it('arma el texto completo de la adscripción', () => {
    expect(adscripcionTexto('Dep', 'Dir', null)).toBe('Dep · Dir');
  });
});
