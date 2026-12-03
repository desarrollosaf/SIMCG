import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { DeteccionController } from './deteccion.controller';
import { ROLES_DETECCION } from '../common/roles-pantallas';

describe('DeteccionController', () => {
  it('cada endpoint declara los roles de Detección', () => {
    const esperados = [
      'omisos',
      'preventivos',
      'oficioPrevioOmiso',
      'oficioPrevioPreventivo',
      'oficioOmiso',
      'oficioPreventivo',
      'modoEnvios',
      'correoPreventivo',
      'correosExcel',
    ];
    const proto = DeteccionController.prototype as unknown as Record<
      string,
      unknown
    >;
    const metodos = Object.getOwnPropertyNames(proto).filter(
      (n) => n !== 'constructor',
    );
    expect(metodos.sort()).toEqual([...esperados].sort());
    for (const metodo of esperados) {
      const declarados: unknown = Reflect.getMetadata(
        ROLES_KEY,
        proto[metodo] as object,
      );
      expect({ metodo, roles: declarados }).toEqual({
        metodo,
        roles: ROLES_DETECCION,
      });
    }
  });
});
