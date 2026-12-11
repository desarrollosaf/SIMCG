// Única fuente de verdad de qué rol ve qué sección. Los nombres de rol son
// los de la tabla roles de la base compartida con Declaranet.
export const ROL_ADMINISTRADOR = 'Administrador';

export const ROLES_SIMCG = [
  ROL_ADMINISTRADOR,
  'Registro',
  'Consulta',
  'Estadistica',
  'Estadistica2',
] as const;

export type Seccion =
  | 'servidores'
  | 'carga-registros'
  | 'libros-cierre'
  | 'deteccion'
  | 'reportes'
  | 'declaraciones'
  | 'notificaciones'
  | 'estadisticas'
  | 'administracion';

const SOLO_ADMIN: readonly string[] = [ROL_ADMINISTRADOR];
// Como el menú del sistema viejo (layouts/mcg.blade.php, bloques @role).
const DETECCION: readonly string[] = [ROL_ADMINISTRADOR, 'Consulta', 'Estadistica', 'Estadistica2'];
const REPORTES: readonly string[] = [ROL_ADMINISTRADOR, 'Consulta'];
// En el viejo el permiso de estadísticas también deja pasar a Estadistica.
const ESTADISTICAS: readonly string[] = [
  ROL_ADMINISTRADOR,
  'Consulta',
  'Estadistica',
  'Estadistica2',
];

export const ROLES_POR_SECCION: Record<Seccion, readonly string[]> = {
  servidores: ROLES_SIMCG,
  'carga-registros': [ROL_ADMINISTRADOR, 'Registro'],
  deteccion: DETECCION,
  reportes: REPORTES,
  declaraciones: SOLO_ADMIN,
  estadisticas: ESTADISTICAS,
  'libros-cierre': SOLO_ADMIN,
  notificaciones: SOLO_ADMIN,
  administracion: SOLO_ADMIN,
};

export function puedeVer(roles: readonly string[] | null | undefined, seccion: Seccion): boolean {
  const permitidos = ROLES_POR_SECCION[seccion];
  return !!roles?.some((rol) => permitidos.includes(rol));
}

// Acciones dentro de Servidores (el backend las vuelve a validar). Como el sistema
// viejo: todos los roles del padrón dan de alta, editan y cambian el obligado.
const ESCRIBE_SERVIDORES: readonly string[] = ROLES_SIMCG;
// Estadistica tiene el permiso No_edit del viejo: no registra movimientos.
const REGISTRA_MOVIMIENTOS: readonly string[] = ROLES_SIMCG.filter((rol) => rol !== 'Estadistica');

/** Alta y edición de servidores y cambio de obligado. */
export function puedeEditarServidores(roles: readonly string[] | null | undefined): boolean {
  return !!roles?.some((rol) => ESCRIBE_SERVIDORES.includes(rol));
}

/** Registro de un movimiento nuevo desde la ventana de movimientos. */
export function puedeRegistrarMovimientos(roles: readonly string[] | null | undefined): boolean {
  return !!roles?.some((rol) => REGISTRA_MOVIMIENTOS.includes(rol));
}

// Igual que el sistema viejo: solo estos roles ven los PDF de la declaración.
const ROLES_PDF: readonly string[] = [ROL_ADMINISTRADOR, 'Consulta'];

export function puedeVerPdf(roles: readonly string[] | null | undefined): boolean {
  return !!roles?.some((rol) => ROLES_PDF.includes(rol));
}
