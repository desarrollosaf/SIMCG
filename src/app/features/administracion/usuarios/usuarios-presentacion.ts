import { UsuarioAcceso } from '../../../core/services/usuarios.service';
import { filtrarPorPalabras, ordenarPorValor, pajarNormalizado } from '../../../shared/utils/texto';

export type ClaveOrdenUsuario = 'nombre' | 'rol';

export interface OrdenUsuario {
  clave: ClaveOrdenUsuario;
  direccion: 'asc' | 'desc';
}

export const rolDe = (u: UsuarioAcceso): string => u.roles.join(', ');

/** Búsqueda en el navegador: todas las palabras deben aparecer en alguna columna visible. */
export function filtrarUsuarios(filas: UsuarioAcceso[], texto: string): UsuarioAcceso[] {
  return filtrarPorPalabras(
    filas,
    texto,
    pajarNormalizado((u: UsuarioAcceso) =>
      [u.nombre, u.curp, u.dependencia, u.direccion, u.departamento, u.email, rolDe(u)]
        .filter(Boolean)
        .join(' '),
    ),
  );
}

export function ordenarUsuarios(
  filas: UsuarioAcceso[],
  orden: OrdenUsuario | null,
): UsuarioAcceso[] {
  if (!orden) return filas;
  return ordenarPorValor(filas, orden.direccion, (u) =>
    orden.clave === 'nombre' ? u.nombre : rolDe(u),
  );
}
