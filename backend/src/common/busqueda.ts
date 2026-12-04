import { Op } from 'sequelize';
import type { WhereOptions } from 'sequelize';

// Campos donde se busca a un servidor público (requiere incluir dependencia,
// dirección y departamento con esos alias).
export const CAMPOS_BUSQUEDA_SERVIDOR = [
  'nombre',
  'primerApellido',
  'segundoApellido',
  'curp',
  '$dependencia.nombre$',
  '$direccion.nombre$',
  '$departamento.nombre$',
];

// Escapa los comodines de LIKE para que la búsqueda sea literal.
export const escaparLike = (texto: string): string =>
  texto.replace(/[\\%_]/g, (c) => `\\${c}`);

// Condición LIKE que contiene la palabra (literal) en cualquier parte.
export const contiene = (palabra: string): { [Op.like]: string } => ({
  [Op.like]: `%${escaparLike(palabra)}%`,
});

// Palabras separadas por espacios; ignora los vacíos.
export const palabrasDe = (texto: string | undefined): string[] =>
  (texto ?? '').split(/\s+/).filter(Boolean);

// Cada palabra debe aparecer en algún campo (no necesariamente el mismo).
export const condicionPorPalabras = (
  palabras: string[],
  campos: string[],
): WhereOptions => ({
  [Op.and]: palabras.map((palabra) => {
    const like = contiene(palabra);
    return { [Op.or]: campos.map((campo) => ({ [campo]: like })) };
  }),
});
