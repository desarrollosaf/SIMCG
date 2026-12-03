import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { LibrosCierreController } from '../libros-cierre/libros-cierre.controller';
import { CargaRegistrosController } from './carga-registros.controller';

// Roles efectivos de un handler: el del método manda sobre el de la clase.
const roles = (
  controlador: { prototype: object },
  metodo: string,
): string[] => {
  const handler = (controlador.prototype as Record<string, () => void>)[metodo];
  return (
    (Reflect.getMetadata(ROLES_KEY, handler) as string[] | undefined) ??
    (Reflect.getMetadata(ROLES_KEY, controlador) as string[] | undefined) ??
    []
  );
};

describe('roles de los controladores de cargas y libros', () => {
  it('alta masiva de servidores: Administrador y Registro', () => {
    for (const m of ['previsualizarVarios', 'confirmarVarios']) {
      expect(roles(CargaRegistrosController, m)).toEqual([
        'Administrador',
        'Registro',
      ]);
    }
  });

  it('libros: solo Administrador en todas las rutas', () => {
    for (const m of [
      'anios',
      'resumen',
      'declaraciones',
      'actas',
      'subirActa',
      'acta',
      'soporte',
    ]) {
      expect(roles(LibrosCierreController, m)).toEqual(['Administrador']);
    }
  });
});
