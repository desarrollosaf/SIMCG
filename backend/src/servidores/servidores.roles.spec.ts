import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { ServidoresController } from './servidores.controller';

// Roles efectivos de un handler: el del método manda sobre el de la clase.
const roles = (metodo: string): string[] => {
  const handler = (
    ServidoresController.prototype as unknown as Record<string, () => void>
  )[metodo];
  return (
    (Reflect.getMetadata(ROLES_KEY, handler) as string[] | undefined) ??
    (Reflect.getMetadata(ROLES_KEY, ServidoresController) as
      string[] | undefined) ??
    []
  );
};

const TODOS = [
  'Administrador',
  'Registro',
  'Consulta',
  'Estadistica',
  'Estadistica2',
];

describe('roles del padrón (como el sistema viejo)', () => {
  it('todos los roles consultan, dan de alta, editan y cambian el obligado', () => {
    for (const m of [
      'listar',
      'detalle',
      'verificarCurp',
      'crear',
      'actualizar',
      'versionLarga',
      'historial',
      'permitidos',
      'obligado',
    ]) {
      expect(roles(m)).toEqual(TODOS);
    }
  });

  it('Estadistica (No_edit en el viejo) no registra movimientos', () => {
    expect(roles('crearMovimiento')).toEqual([
      'Administrador',
      'Registro',
      'Consulta',
      'Estadistica2',
    ]);
  });

  it('solo Administrador y Consulta eliminan movimientos', () => {
    expect(roles('eliminarMovimiento')).toEqual(['Administrador', 'Consulta']);
  });
});
