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
// Estadísticas por tipo.
export const ROLES_ESTADISTICAS = [
  ROL_ADMINISTRADOR,
  'Consulta',
  'Estadistica2',
];
// Declaraciones (fiscal, aclaraciones fiscal y aclaraciones).
export const ROLES_DECLARACIONES = [ROL_ADMINISTRADOR];
