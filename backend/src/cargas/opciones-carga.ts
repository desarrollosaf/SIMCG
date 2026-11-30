import { BadRequestException } from '@nestjs/common';
import type { EquivalenciaConfirmada } from './adscripcion';
import type { OpcionesCarga } from './cargas-servidores.service';

const NIVELES = ['dependencia', 'direccion', 'departamento'];

function leerJson(texto: string | undefined, nombre: string): unknown {
  if (texto === undefined || texto === '') return undefined;
  try {
    return JSON.parse(texto);
  } catch {
    throw new BadRequestException(`El dato "${nombre}" no es válido`);
  }
}

// Convierte los campos de texto (JSON) que acompañan al archivo en las opciones de carga.
export function parsearOpciones(
  mapeo?: string,
  equivalencias?: string,
): OpcionesCarga {
  const opciones: OpcionesCarga = {};

  const m = leerJson(mapeo, 'mapeo');
  if (m !== undefined) {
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
    opciones.mapeo = limpio;
  }

  const e = leerJson(equivalencias, 'equivalencias');
  if (e !== undefined) {
    if (!Array.isArray(e)) {
      throw new BadRequestException('Las equivalencias no son válidas');
    }
    opciones.equivalencias = e.map((x: Record<string, unknown>) => {
      const valido =
        x &&
        typeof x === 'object' &&
        NIVELES.includes(x.nivel as string) &&
        typeof x.nombre === 'string' &&
        Number.isInteger(x.catalogoId) &&
        (x.catalogoId as number) >= 0;
      if (!valido) {
        throw new BadRequestException('Las equivalencias no son válidas');
      }
      return {
        nivel: x.nivel,
        clave: typeof x.clave === 'string' ? x.clave : '',
        nombre: x.nombre,
        contexto: typeof x.contexto === 'string' ? x.contexto : '',
        catalogoId: x.catalogoId,
      } as EquivalenciaConfirmada;
    });
  }
  return opciones;
}
