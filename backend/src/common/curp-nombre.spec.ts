import { validarCurpContraDatos } from './curp-nombre';

const base = { primerApellido: 'VELAZQUEZ', segundoApellido: 'PEREZ' };

describe('validarCurpContraDatos', () => {
  it('JOSE IVAN usa IVAN', () => {
    const r = validarCurpContraDatos({
      ...base,
      nombre: 'JOSE IVAN',
      curp: 'VEPI981210HMCLRV09',
      fechaNacimiento: '1998-12-10',
    });
    expect(r.ok).toBe(true);
    expect(r.esperado).toBe('VEPI981210');
    expect(r.consonantes).toBe('LRV');
  });

  it('reporta diferencia clara cuando se usó JOSE', () => {
    const r = validarCurpContraDatos({
      ...base,
      nombre: 'JOSE IVAN',
      curp: 'VEPJ981210HMCLRS09',
    });
    expect(r.ok).toBe(false);
    expect(r.diferencias[0]).toBe(
      'La CURP empieza con VEPJ pero por el nombre debería ser VEPI',
    );
    expect(r.okConsonantes).toBe(false);
  });

  it('MARIA X usa el segundo nombre', () => {
    const r = validarCurpContraDatos({
      ...base,
      nombre: 'María Xóchitl',
      curp: 'VEPX000101MMCLRC09',
    });
    expect(r.iniciales).toBe('VEPX');
    expect(r.consonantes).toBe('LRC');
    expect(r.ok).toBe(true);
  });

  it('MA. y J. se omiten; un solo nombre MARIA se conserva', () => {
    expect(
      validarCurpContraDatos({ ...base, nombre: 'MA. LUISA', curp: '' })
        .iniciales,
    ).toBe('VEPL');
    expect(
      validarCurpContraDatos({ ...base, nombre: 'J. LUIS', curp: '' })
        .iniciales,
    ).toBe('VEPL');
    expect(
      validarCurpContraDatos({ ...base, nombre: 'MARIA', curp: '' }).iniciales,
    ).toBe('VEPM');
  });

  it('ignora partículas en apellidos compuestos (DE LA)', () => {
    const r = validarCurpContraDatos({
      nombre: 'ANA',
      primerApellido: 'DE LA CRUZ',
      segundoApellido: 'DEL RIO',
      curp: 'CURA000101MMCRXN09',
    });
    expect(r.iniciales).toBe('CURA');
    expect(r.consonantes).toBe('RXN');
    expect(r.ok).toBe(true);
  });

  it('sin segundo apellido usa X', () => {
    const r = validarCurpContraDatos({
      nombre: 'LUIS',
      primerApellido: 'GOMEZ',
      segundoApellido: null,
      curp: 'GOXL000101HMCMXS09',
    });
    expect(r.iniciales).toBe('GOXL');
    expect(r.consonantes).toBe('MXS');
    expect(r.ok).toBe(true);
  });

  it('Ñ cuenta como X', () => {
    const r = validarCurpContraDatos({
      nombre: 'NIEVES',
      primerApellido: 'NUÑEZ',
      segundoApellido: 'ÑANDU',
      curp: '',
    });
    expect(r.iniciales).toBe('NUXN');
    expect(r.consonantes).toBe('XNV');
    const r2 = validarCurpContraDatos({
      nombre: 'ÑOÑO',
      primerApellido: 'ÑU',
      curp: '',
    });
    expect(r2.iniciales).toBe('XUXX');
  });

  it('palabra altisonante cambia la 2a letra por X', () => {
    const r = validarCurpContraDatos({
      nombre: 'IVAN',
      primerApellido: 'BUENO',
      segundoApellido: 'ESTRADA',
      curp: '',
    });
    expect(r.iniciales).toBe('BXEI');
    const r2 = validarCurpContraDatos({
      nombre: 'OSCAR',
      primerApellido: 'PEREZ',
      segundoApellido: 'DOMINGUEZ',
      curp: '',
    });
    expect(r2.iniciales).toBe('PXDO');
  });

  it('ignora acentos, diéresis y puntuación', () => {
    const r = validarCurpContraDatos({
      nombre: 'Ángel',
      primerApellido: 'Güemes',
      segundoApellido: "O'Brien",
      curp: '',
    });
    expect(r.iniciales).toBe('GUOA');
  });

  it('compara la fecha de nacimiento', () => {
    const r = validarCurpContraDatos({
      ...base,
      nombre: 'IVAN',
      curp: 'VEPI981211HMCLRV09',
      fechaNacimiento: new Date('1998-12-10'),
    });
    expect(r.ok).toBe(false);
    expect(r.diferencias.some((d) => d.includes('981210'))).toBe(true);
  });
});
