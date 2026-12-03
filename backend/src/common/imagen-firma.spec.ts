import { tipoImagenPorFirma } from './imagen-firma';

describe('tipoImagenPorFirma', () => {
  it('reconoce PNG, JPEG y GIF por sus primeros bytes', () => {
    expect(
      tipoImagenPorFirma(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      ),
    ).toEqual({ mime: 'image/png', extension: 'png' });
    expect(
      tipoImagenPorFirma(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))?.mime,
    ).toBe('image/jpeg');
    expect(tipoImagenPorFirma(Buffer.from('GIF89a....'))?.mime).toBe(
      'image/gif',
    );
  });

  it('rechaza lo que no es imagen o está vacío', () => {
    expect(tipoImagenPorFirma(Buffer.from('<svg></svg>'))).toBeNull();
    expect(tipoImagenPorFirma(Buffer.from('%PDF-1.4'))).toBeNull();
    expect(tipoImagenPorFirma(Buffer.alloc(0))).toBeNull();
  });
});
