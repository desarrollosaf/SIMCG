import { folioFicha, nombreFicha, numeroFicha } from './ficha';

describe('ficha de usuario', () => {
  it('rellena el folio a 4 dígitos sin tocar los más largos', () => {
    expect(folioFicha('7')).toBe('0007');
    expect(folioFicha('19')).toBe('0019');
    expect(folioFicha('12345')).toBe('12345');
  });

  it('deja intacto un folio no numérico', () => {
    expect(folioFicha(' A-7 ')).toBe('A-7');
  });

  it('arma el número de oficio con el año del folio', () => {
    expect(numeroFicha('19', 2026)).toBe('CPL/DSP/MCG/0019/2026');
    expect(numeroFicha('CPL/DSP/MCG/3', 2024)).toBe('CPL/DSP/MCG/0003/2024');
  });

  it('pone el nombre en mayúsculas sin espacios dobles', () => {
    expect(nombreFicha('ana maría', 'lópez', null)).toBe('ANA MARÍA LÓPEZ');
  });
});
