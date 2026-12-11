import {
  ROLES_DECLARACIONES,
  ROLES_DETECCION,
  ROLES_ESTADISTICAS,
  ROLES_REPORTES,
} from './roles-pantallas';

describe('roles-pantallas', () => {
  it('tablas de roles como el menú del sistema viejo', () => {
    expect(ROLES_DETECCION).toEqual([
      'Administrador',
      'Consulta',
      'Estadistica',
      'Estadistica2',
    ]);
    expect(ROLES_REPORTES).toEqual(['Administrador', 'Consulta']);
    expect(ROLES_ESTADISTICAS).toEqual([
      'Administrador',
      'Consulta',
      'Estadistica',
      'Estadistica2',
    ]);
    expect(ROLES_DECLARACIONES).toEqual(['Administrador']);
  });
});
