import { BadRequestException } from '@nestjs/common';
import type { OpcionesCarga } from './cargas-servidores.service';

const MAX_RENGLONES = 100000;

function leerJson(texto: string | undefined, nombre: string): unknown {
  if (texto === undefined || texto === '') return undefined;
  try {
    return JSON.parse(texto);
  } catch {
    throw new BadRequestException(`El dato "${nombre}" no es válido`);
  }
}

function validarMapeo(m: unknown): Record<string, number | null> {
  if (typeof m !== 'object' || m === null || Array.isArray(m)) {
    throw new BadRequestException('El mapeo de columnas no es válido');
  }
  const limpio: Record<string, number | null> = {};
  for (const [clave, valor] of Object.entries(m)) {
    if (valor !== null && !Number.isInteger(valor)) {
      throw new BadRequestException('El mapeo de columnas no es válido');
    }
    limpio[clave] = valor as number | null;
  }
  return limpio;
}

// Mapeos por archivo: objeto {"0": {...}, "1": {...}} indexado por el orden de los archivos.
export function parsearMapeos(
  mapeos: string | undefined,
  cantidad: number,
): OpcionesCarga[] {
  const resultado: OpcionesCarga[] = Array.from(
    { length: cantidad },
    () => ({}),
  );
  const m = leerJson(mapeos, 'mapeos');
  if (m === undefined) return resultado;
  if (typeof m !== 'object' || m === null || Array.isArray(m)) {
    throw new BadRequestException('Los mapeos de columnas no son válidos');
  }
  for (const [indice, valor] of Object.entries(m)) {
    const i = Number(indice);
    if (!Number.isInteger(i) || i < 0 || i >= cantidad) {
      throw new BadRequestException('Los mapeos de columnas no son válidos');
    }
    resultado[i] = { mapeo: validarMapeo(valor) };
  }
  return resultado;
}

// Renglones elegidos por archivo: [{ archivo: índice, renglones: [..] }].
export function parsearSeleccion(
  seleccion: string | undefined,
  cantidad: number,
): { archivo: number; renglones: number[] }[] {
  const s = leerJson(seleccion, 'seleccion');
  if (!Array.isArray(s) || s.length > cantidad) {
    throw new BadRequestException('La selección de renglones no es válida');
  }
  return s.map((e: unknown) => {
    const { archivo, renglones } = (e ?? {}) as {
      archivo?: unknown;
      renglones?: unknown;
    };
    if (
      !Number.isInteger(archivo) ||
      (archivo as number) < 0 ||
      (archivo as number) >= cantidad ||
      !Array.isArray(renglones) ||
      renglones.length > MAX_RENGLONES ||
      !renglones.every((n) => Number.isInteger(n) && (n as number) > 0)
    ) {
      throw new BadRequestException('La selección de renglones no es válida');
    }
    return {
      archivo: archivo as number,
      renglones: [...new Set(renglones as number[])],
    };
  });
}

// Convierte los campos de texto (JSON) que acompañan al archivo en las opciones de carga.
export function parsearOpciones(
  mapeo?: string,
  renglones?: string,
): OpcionesCarga {
  const opciones: OpcionesCarga = {};

  const m = leerJson(mapeo, 'mapeo');
  if (m !== undefined) opciones.mapeo = validarMapeo(m);

  const r = leerJson(renglones, 'renglones');
  if (r !== undefined) {
    if (
      !Array.isArray(r) ||
      r.length > MAX_RENGLONES ||
      !r.every((n) => Number.isInteger(n) && (n as number) > 0)
    ) {
      throw new BadRequestException(
        'Los renglones seleccionados no son válidos',
      );
    }
    opciones.renglones = [...new Set(r as number[])];
  }
  return opciones;
}
