import { User } from '../database/models/user.model';

/** Dominios reservados que solo se usan en correos de prueba. */
const DOMINIOS_PRUEBA = ['example.com', 'example.net', 'example.org'];

/**
 * Correo de prueba: su dominio (sin mayúsculas ni espacios) es exactamente
 * example.com/.net/.org o termina en ".test". No busca «example» suelto.
 */
export function esCorreoPrueba(email: string | null): boolean {
  if (!email) return false;
  const limpio = email.trim().toLowerCase();
  const arroba = limpio.lastIndexOf('@');
  if (arroba < 0) return false;
  const dominio = limpio.slice(arroba + 1);
  return DOMINIOS_PRUEBA.includes(dominio) || dominio.endsWith('.test');
}

/**
 * Ids de servidores públicos de prueba: tienen al menos un usuario y todos
 * sus correos son de prueba.
 */
export function idsServidoresPrueba(
  usuarios: { servidorPublicoId: number | string; email: string | null }[],
): number[] {
  const todosDePrueba = new Map<number, boolean>();
  for (const u of usuarios) {
    const id = Number(u.servidorPublicoId);
    todosDePrueba.set(
      id,
      (todosDePrueba.get(id) ?? true) && esCorreoPrueba(u.email),
    );
  }
  return [...todosDePrueba].filter(([, prueba]) => prueba).map(([id]) => id);
}

/** Ids (numéricos) de los servidores públicos de prueba, según los usuarios guardados. */
export async function cargarIdsPrueba(
  userModel: typeof User,
): Promise<Set<number>> {
  const usuarios = (await userModel.findAll({
    attributes: ['servidorPublicoId', 'email'],
    raw: true,
  })) as unknown as { servidorPublicoId: number | string; email: string }[];
  return new Set(idsServidoresPrueba(usuarios));
}
