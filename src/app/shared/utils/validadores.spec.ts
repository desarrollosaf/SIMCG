import { FormControl } from '@angular/forms';
import { contieneEtiquetas, MENSAJE_SIN_ETIQUETAS, sinEtiquetas } from './validadores';

describe('sinEtiquetas', () => {
  it.each([
    '<script>alert(1)</script>',
    'a <b>x',
    '</div>',
    '<!-- x',
    '<?php',
    'JavaScript:alert(1)',
    'x javascript:y',
  ])('rechaza %s', (texto) => {
    expect(sinEtiquetas(new FormControl(texto))).toEqual({ sinEtiquetas: MENSAJE_SIN_ETIQUETAS });
  });

  it.each(['', 'JUAN PÉREZ', '5 < 6', 'a<1', 'correo@dominio.gob.mx', 'Oficio 12/2026'])(
    'acepta %s',
    (texto) => {
      expect(sinEtiquetas(new FormControl(texto))).toBeNull();
      expect(contieneEtiquetas(texto)).toBe(false);
    },
  );

  it('acepta valores nulos o que no son texto', () => {
    expect(sinEtiquetas(new FormControl(null))).toBeNull();
    expect(sinEtiquetas(new FormControl(5))).toBeNull();
  });
});
