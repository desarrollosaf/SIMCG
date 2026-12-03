import { UsuarioAcceso } from '../../../core/services/usuarios.service';

export const TAMANOS_PAGINA_USUARIOS = [10, 20, 50, 100];

export type ClaveOrdenUsuario = 'nombre' | 'rol';

export interface OrdenUsuario {
  clave: ClaveOrdenUsuario;
  direccion: 'asc' | 'desc';
}

export const rolDe = (u: UsuarioAcceso): string => u.roles.join(', ');

const sinAcentos = (t: string): string => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Búsqueda en el navegador: todas las palabras deben aparecer en alguna columna visible. */
export function filtrarUsuarios(filas: UsuarioAcceso[], texto: string): UsuarioAcceso[] {
  const palabras = sinAcentos(texto.trim()).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return filas;
  return filas.filter((u) => {
    const pajar = sinAcentos(
      [u.nombre, u.curp, u.dependencia, u.direccion, u.departamento, u.email, rolDe(u)]
        .filter(Boolean)
        .join(' '),
    );
    return palabras.every((p) => pajar.includes(p));
  });
}

const colador = new Intl.Collator('es', { sensitivity: 'base' });

export function ordenarUsuarios(
  filas: UsuarioAcceso[],
  orden: OrdenUsuario | null,
): UsuarioAcceso[] {
  if (!orden) return filas;
  const signo = orden.direccion === 'asc' ? 1 : -1;
  const valor = (u: UsuarioAcceso) => (orden.clave === 'nombre' ? u.nombre : rolDe(u));
  return [...filas].sort((a, b) => signo * colador.compare(valor(a), valor(b)));
}
