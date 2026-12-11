import { normalizarTitulo } from '../common/texto';
import { parecido } from './columnas-servidores';

export type NivelAdscripcion = 'dependencia' | 'direccion' | 'departamento';

export interface ItemCatalogo {
  id: number;
  nombre: string;
  // Dirección y departamento: a qué dependencia / dirección pertenecen.
  dependenciaId?: number;
  direccionId?: number;
}

export interface Catalogos {
  dependencias: ItemCatalogo[];
  direcciones: ItemCatalogo[];
  departamentos: ItemCatalogo[];
}

const ABREVIATURAS: Record<string, string> = {
  DIR: 'DIRECCION',
  DIREC: 'DIRECCION',
  DIRECC: 'DIRECCION',
  SUBDIR: 'SUBDIRECCION',
  DEPTO: 'DEPARTAMENTO',
  DEPTOS: 'DEPARTAMENTOS',
  DPTO: 'DEPARTAMENTO',
  DPTOS: 'DEPARTAMENTOS',
  COORD: 'COORDINACION',
  COORDIN: 'COORDINACION',
  AUDIT: 'AUDITORIA',
  ADMON: 'ADMINISTRACION',
  ADMIN: 'ADMINISTRACION',
  GRAL: 'GENERAL',
  GRL: 'GENERAL',
  SECR: 'SECRETARIA',
  SRIA: 'SECRETARIA',
  UNID: 'UNIDAD',
  INST: 'INSTITUTO',
  INFO: 'INFORMACION',
  INFORM: 'INFORMACION',
  COMUN: 'COMUNICACION',
  PRESUP: 'PRESUPUESTO',
  FINAN: 'FINANZAS',
  PARLAM: 'PARLAMENTARIOS',
  LEGIS: 'LEGISLATIVOS',
  TEC: 'TECNICOS',
  TECN: 'TECNICOS',
  ORG: 'ORGANO',
  SUP: 'SUPERIOR',
  FISC: 'FISCALIZACION',
  CONTR: 'CONTRALORIA',
  RECS: 'RECURSOS',
  ASUNT: 'ASUNTOS',
  PROC: 'PROCESOS',
  SERV: 'SERVICIOS',
  EST: 'ESTUDIOS',
};

const ARTICULOS = new Set(['DE', 'DEL', 'LA', 'LAS', 'LOS', 'EL']);

// Forma comparable de un nombre: abreviaturas expandidas y sin artículos.
// "COORD DE SECRETARIOS TECNICOS" y "Coordinación de Secretarios Técnicos" dan lo mismo.
export function formaComparable(texto: string): string {
  const palabras = normalizarTitulo(texto).split(' ').filter(Boolean);
  return palabras
    .map((p, i) => (i === 0 && p === 'U' ? 'UNIDAD' : (ABREVIATURAS[p] ?? p)))
    .filter((p) => !ARTICULOS.has(p))
    .join(' ');
}

// Sin espacios: "P. A. N." y "P.A.N" quedan iguales.
const compacta = (texto: string) => formaComparable(texto).replace(/ /g, '');

export function puntaje(a: string, b: string): number {
  const fa = formaComparable(a);
  const fb = formaComparable(b);
  if (fa.replace(/ /g, '') === fb.replace(/ /g, '')) return 1;
  let mejor = parecido(fa, fb);
  const ta = new Set(fa.split(' '));
  const tb = new Set(fb.split(' '));
  const comunes = [...ta].filter((t) => tb.has(t)).length;
  const menor = Math.min(ta.size, tb.size);
  if (menor >= 2 && comunes === menor) mejor = Math.max(mejor, 0.85);
  // Nombres cortados por el límite de caracteres: "DESARR" ~ "DESARROLLO".
  const lb = [...tb];
  const coincide = (t: string) =>
    lb.some(
      (u) =>
        u === t ||
        (Math.min(u.length, t.length) >= 4 &&
          (u.startsWith(t) || t.startsWith(u))),
    );
  const la = [...ta];
  if (la.length >= 2 && la.length === lb.length && la.every(coincide)) {
    mejor = Math.max(mejor, 0.9);
  }
  return mejor;
}

// Puntaje mínimo para aceptar sola una coincidencia aproximada.
export const UMBRAL_APROXIMADO = 0.7;

export interface EntradaFila {
  // Texto del archivo (vacío si no hay columna o dato).
  idDependencia: string;
  idDireccion: string;
  idDepartamento: string;
  cveDependencia: string;
  dependencia: string;
  cveDireccion: string;
  direccion: string;
  cveDepartamento: string;
  departamento: string;
}

// Adscripción que ya tiene un servidor público (movimientos).
export interface AdscripcionActual {
  dependenciaId: number | null;
  direccionId: number | null;
  departamentoId: number | null;
}

export interface SalidaFila {
  // Ids finales a guardar (null = sin dato).
  dependenciaId: number | null;
  direccionId: number | null;
  departamentoId: number | null;
  // Cómo quedó la dependencia: el alta exige que se haya encontrado.
  dependencia: 'sin_dato' | 'resuelta' | 'no_encontrada';
  // Lo que venía en el archivo para la dependencia (para explicar el error).
  textoDependencia: string;
  avisos: string[];
}

interface Hallazgo {
  estado: 'sin_dato' | 'encontrado' | 'no_encontrado';
  // null con estado 'encontrado' = el catálogo dice "sin dirección / departamento".
  id: number | null;
  aproximado: boolean;
  texto: string;
}

interface ParametrosBusqueda {
  nivel: NivelAdscripcion;
  idTexto: string;
  nombre: string;
  candidatos: ItemCatalogo[];
  amplios?: ItemCatalogo[];
  igualA?: string;
}

const NOMBRE_NIVEL: Record<NivelAdscripcion, string> = {
  dependencia: 'dependencia',
  direccion: 'dirección',
  departamento: 'departamento',
};
const ARTICULO_NIVEL: Record<NivelAdscripcion, string> = {
  dependencia: 'la',
  direccion: 'la',
  departamento: 'el',
};

const sinNulos = (n: number | null | undefined) => n ?? null;

/**
 * Resuelve la adscripción de un renglón contra el catálogo sin pedir
 * confirmaciones: toma la coincidencia exacta o la más parecida (si supera el
 * umbral y no hay empate) y deja un aviso cuando fue aproximada o no se encontró.
 */
export class ResolutorAdscripcion {
  constructor(private readonly catalogos: Catalogos) {}

  resolverFila(e: EntradaFila, actual: AdscripcionActual | null): SalidaFila {
    const avisos: string[] = [];

    const dep = this.hallar({
      nivel: 'dependencia',
      idTexto: e.idDependencia,
      nombre: e.dependencia,
      candidatos: this.catalogos.dependencias,
    });

    if (dep.estado !== 'encontrado' && !actual) {
      // Alta sin dependencia: el renglón tendrá error; no hay nada más que resolver.
      return {
        dependenciaId: null,
        direccionId: null,
        departamentoId: null,
        dependencia: dep.estado === 'sin_dato' ? 'sin_dato' : 'no_encontrada',
        textoDependencia: dep.texto,
        avisos,
      };
    }

    let dependenciaId = sinNulos(actual?.dependenciaId);
    let direccionId = sinNulos(actual?.direccionId);
    let departamentoId = sinNulos(actual?.departamentoId);
    let omitirInferiores = false;

    if (dep.estado === 'encontrado') {
      dependenciaId = dep.id;
      this.avisarAproximado('dependencia', dep, dependenciaId, avisos);
    } else if (dep.estado === 'no_encontrado') {
      avisos.push(this.avisoNoEncontrado('dependencia', dep.texto, actual));
      // Lo de abajo del archivo pertenecía a esa dependencia: no se usa.
      omitirInferiores = true;
    }

    if (!omitirInferiores) {
      // --- Dirección
      const dir = this.hallar({
        nivel: 'direccion',
        idTexto: e.idDireccion,
        nombre: e.direccion,
        candidatos: this.catalogos.direcciones.filter(
          (d) => dependenciaId === null || d.dependenciaId === dependenciaId,
        ),
      });
      if (dir.estado === 'encontrado') {
        direccionId = dir.id;
        this.avisarAproximado('direccion', dir, direccionId, avisos);
      } else if (dir.estado === 'no_encontrado') {
        avisos.push(this.avisoNoEncontrado('direccion', dir.texto, actual));
      }
      // Una dirección que no es de la dependencia no se puede conservar.
      if (
        direccionId !== null &&
        (direccionId !== actual?.direccionId ||
          dependenciaId !== actual?.dependenciaId)
      ) {
        const d = this.catalogos.direcciones.find((x) => x.id === direccionId);
        if (!d || d.dependenciaId !== dependenciaId) {
          avisos.push(
            `La dirección «${d?.nombre.trim() ?? direccionId}» no pertenece a la dependencia; se deja sin dirección`,
          );
          direccionId = null;
          departamentoId = null;
        }
      }

      // --- Departamento
      const enDependencia = this.catalogos.departamentos.filter(
        (d) => dependenciaId === null || d.dependenciaId === dependenciaId,
      );
      const depto = this.hallar({
        nivel: 'departamento',
        idTexto: e.idDepartamento,
        nombre: e.departamento,
        candidatos: enDependencia.filter(
          (d) => !direccionId || d.direccionId === direccionId,
        ),
        amplios: enDependencia,
        // Grupos parlamentarios: el departamento se llama igual que la dirección.
        igualA: e.direccion,
      });
      if (depto.estado === 'encontrado') {
        departamentoId = depto.id;
        this.avisarAproximado('departamento', depto, departamentoId, avisos);
        // Si el departamento es de otra dirección de la dependencia, manda el departamento.
        const enCatalogo = enDependencia.find((d) => d.id === departamentoId);
        if (enCatalogo?.direccionId && enCatalogo.direccionId !== direccionId) {
          direccionId = enCatalogo.direccionId;
        }
      } else if (depto.estado === 'no_encontrado') {
        avisos.push(
          this.avisoNoEncontrado('departamento', depto.texto, actual),
        );
      }
      if (
        departamentoId !== null &&
        (departamentoId !== actual?.departamentoId ||
          direccionId !== actual?.direccionId)
      ) {
        const d = this.catalogos.departamentos.find(
          (x) => x.id === departamentoId,
        );
        if (
          !d ||
          direccionId === null ||
          d.direccionId !== direccionId ||
          d.dependenciaId !== dependenciaId
        ) {
          avisos.push(
            `El departamento «${d?.nombre.trim() ?? departamentoId}» no pertenece a la dirección; se deja sin departamento`,
          );
          departamentoId = null;
        }
      }
    }

    return {
      dependenciaId,
      direccionId,
      departamentoId,
      dependencia:
        dep.estado === 'encontrado'
          ? 'resuelta'
          : dep.estado === 'sin_dato'
            ? 'sin_dato'
            : 'no_encontrada',
      textoDependencia: dep.texto,
      avisos,
    };
  }

  private avisoNoEncontrado(
    nivel: NivelAdscripcion,
    texto: string,
    actual: AdscripcionActual | null,
  ): string {
    const nombre = NOMBRE_NIVEL[nivel];
    const base = `No se encontró ${ARTICULO_NIVEL[nivel]} ${nombre} «${texto}» en el catálogo`;
    return actual
      ? `${base}; se conserva la adscripción actual`
      : `${base}; se guardará sin ${nombre}`;
  }

  private avisarAproximado(
    nivel: NivelAdscripcion,
    h: Hallazgo,
    id: number | null,
    avisos: string[],
  ): void {
    if (!h.aproximado || id === null) return;
    const catalogo = this.lista(nivel).find((c) => c.id === id);
    const etiqueta = NOMBRE_NIVEL[nivel];
    const adjetivo = nivel === 'departamento' ? 'aproximado' : 'aproximada';
    avisos.push(
      `${etiqueta.charAt(0).toUpperCase()}${etiqueta.slice(1)} ${adjetivo}: «${h.texto}» → «${catalogo?.nombre.trim() ?? id}»`,
    );
  }

  private hallar(p: ParametrosBusqueda): Hallazgo {
    if (p.idTexto !== '') {
      const n = Number(p.idTexto);
      const existe =
        Number.isInteger(n) && this.lista(p.nivel).some((c) => c.id === n);
      return existe
        ? { estado: 'encontrado', id: n, aproximado: false, texto: p.idTexto }
        : {
            estado: 'no_encontrado',
            id: null,
            aproximado: false,
            texto: p.idTexto,
          };
    }
    if (p.nombre === '') {
      return { estado: 'sin_dato', id: null, aproximado: false, texto: '' };
    }
    const noEncontrado: Hallazgo = {
      estado: 'no_encontrado',
      id: null,
      aproximado: false,
      texto: p.nombre,
    };
    const encontrado = (id: number | null, aproximado: boolean): Hallazgo => ({
      estado: 'encontrado',
      id,
      aproximado,
      texto: p.nombre,
    });

    // 1. Mismo nombre que en el catálogo (dentro de lo que le corresponde).
    const exactas = p.candidatos.filter(
      (c) => puntaje(c.nombre, p.nombre) === 1,
    );
    if (exactas.length === 1) return encontrado(exactas[0].id, false);
    if (exactas.length > 1) return noEncontrado; // ambiguo

    // 2. Mismo nombre, pero en otra dirección de la misma dependencia.
    const ids = new Set(p.candidatos.map((c) => c.id));
    const fuera = (p.amplios ?? []).filter(
      (c) => !ids.has(c.id) && puntaje(c.nombre, p.nombre) === 1,
    );
    if (fuera.length === 1) {
      return encontrado(fuera[0].id, true);
    }
    if (fuera.length > 1) return noEncontrado;

    // 3. Departamento que se llama igual que su dirección y el catálogo no tiene departamentos.
    if (
      p.nivel === 'departamento' &&
      p.candidatos.length === 0 &&
      p.igualA &&
      compacta(p.igualA) === compacta(p.nombre)
    ) {
      return encontrado(null, false);
    }

    // 4. Lo más parecido, si supera el umbral y no hay empate.
    const puntuados = [
      ...p.candidatos,
      ...(p.amplios ?? []).filter((c) => !ids.has(c.id)),
    ]
      .map((c) => ({ c, s: puntaje(c.nombre, p.nombre) }))
      .sort((a, b) => b.s - a.s);
    const [mejor, segundo] = puntuados;
    if (
      mejor &&
      mejor.s >= UMBRAL_APROXIMADO &&
      !(segundo && Math.abs(segundo.s - mejor.s) < 1e-9)
    ) {
      return encontrado(mejor.c.id, true);
    }
    return noEncontrado;
  }

  private lista(nivel: NivelAdscripcion): ItemCatalogo[] {
    return nivel === 'dependencia'
      ? this.catalogos.dependencias
      : nivel === 'direccion'
        ? this.catalogos.direcciones
        : this.catalogos.departamentos;
  }
}
