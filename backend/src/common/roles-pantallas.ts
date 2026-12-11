import { ROL_ADMINISTRADOR } from '../roles/roles.constants';

// Como el menú del sistema viejo, cada pantalla tiene sus roles.
// Omisos y Preventivos: Administrador, Consulta, Estadistica y Estadistica2.
export const ROLES_DETECCION = [
  ROL_ADMINISTRADOR,
  'Consulta',
  'Estadistica',
  'Estadistica2',
];
// Reportes (general, no obligados, padrón, servidor y dependencias).
export const ROLES_REPORTES = [ROL_ADMINISTRADOR, 'Consulta'];
// Estadísticas por tipo. En el viejo el permiso (RoleEstadisticas) también deja
// pasar a Estadistica y su menú se lo mostraba a la única cuenta con ese rol.
export const ROLES_ESTADISTICAS = [
  ROL_ADMINISTRADOR,
  'Consulta',
  'Estadistica',
  'Estadistica2',
];
// Declaraciones (fiscal, aclaraciones fiscal y aclaraciones).
export const ROLES_DECLARACIONES = [ROL_ADMINISTRADOR];
