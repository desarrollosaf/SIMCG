import { decodificar, detectarDelimitador, parsearFecha } from './csv';

describe('csv', () => {
  describe('decodificar', () => {
    it('quita el BOM de UTF-8', () => {
      const buffer = Buffer.concat([
        Buffer.from([0xef, 0xbb, 0xbf]),
        Buffer.from('nombre,ñ'),
      ]);
      expect(decodificar(buffer)).toBe('nombre,ñ');
    });

    it('usa latin1 cuando no es UTF-8 válido (Excel en español)', () => {
      expect(decodificar(Buffer.from('MUÑOZ', 'latin1'))).toBe('MUÑOZ');
    });
  });

  describe('detectarDelimitador', () => {
    it('detecta ; y , por el encabezado', () => {
      expect(detectarDelimitador('a;b;c\n1,2;3')).toBe(';');
      expect(detectarDelimitador('a,b,c\n1;2;3')).toBe(',');
    });
  });

  describe('parsearFecha', () => {
    it('acepta dd/mm/aaaa y aaaa-mm-dd', () => {
      expect(parsearFecha('05/03/2024')).toBe('2024-03-05');
      expect(parsearFecha('5/3/2024')).toBe('2024-03-05');
      expect(parsearFecha('2024-03-05')).toBe('2024-03-05');
    });

    it('rechaza fechas que no existen o con otro formato', () => {
      expect(parsearFecha('31/02/2024')).toBeNull();
      expect(parsearFecha('2024-13-01')).toBeNull();
      expect(parsearFecha('2023-02-29')).toBeNull();
      expect(parsearFecha('hoy')).toBeNull();
      expect(parsearFecha('')).toBeNull();
    });
  });
});
