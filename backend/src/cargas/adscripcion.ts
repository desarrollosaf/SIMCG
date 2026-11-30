import type { NivelAdscripcion } from '../database/models/equivalencia-adscripcion.model';
import { parecido } from './columnas-servidores';

export type { NivelAdscripcion };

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

export type EstadoEquivalencia =
  | 'exacta' // coincide con el catálogo (tras expandir abreviaturas)
  | 'guardada' // la confirmó antes un usuario
  | 'confirmada' // la confirmó el usuario en esta carga
  | 'sugerida' // hay una opción parecida; falta confirmarla
  | 'ambigua' // varias opciones iguales; falta elegir
  | 'sin_coincidencia'; // nada parecido; falta elegir

export const ESTADOS_PENDIENTES: EstadoEquivalencia[] = [
  'sugerida',
  'ambigua',
  'sin_coincidencia',
];

export interface OpcionCatalogo {
  id: number;
  nombre: string;
}

export interface EquivalenciaItem {
  nivel: NivelAdscripcion;
  clave: string;
  nombre: string;
  // Texto (normalizado) de lo que contiene: la dependencia de una dirección, etc.
  contexto: string;
  // Cómo se llama el "padre" en el archivo, para mostrarlo al usuario.
  padre: string;
  renglones: number;
  estado: EstadoEquivalencia;
  // Id elegido o sugerido; 0 = sin dirección / sin departamento.
  catalogoId: number | null;
  opciones: OpcionCatalogo[];
}

// Equivalencia ya decidida (guardada o confirmada ahora).
export interface EquivalenciaConfirmada {
  nivel: NivelAdscripcion;
  clave: string;
  nombre: string;
  contexto: string;
  catalogoId: number;
}

const SIN_ACENTOS = /[̀-ͯ]/g;

// Mayúsculas, sin acentos ni puntos y con espacios simples:
// "Dir. de Recursos  Materiales" -> "DIR DE RECURSOS MATERIALES".
export function normalizarNombre(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(SIN_ACENTOS, '')
    .toUpperCase()
    .replace(/\./g, '')
    .replace(/[^A-Z0-9Ñ]+/g, ' ')
    .trim();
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
  const palabras = normalizarNombre(texto).split(' ').filter(Boolean);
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

const UMBRAL_SUGERENCIA = 0.6;
const MAX_OPCIONES = 40;

const recortar = (texto: string, max: number) => texto.slice(0, max);

export const normalizarClave = (clave: string) =>
  recortar(normalizarNombre(clave), 60);

// Componentes normalizados de una equivalencia (tal como se guardan en la tabla).
export function camposLlave(
  nivel: NivelAdscripcion,
  clave: string,
  nombre: string,
  contexto: string,
) {
  return {
    nivel,
    claveArchivo: normalizarClave(clave),
    nombreArchivo: recortar(normalizarNombre(nombre), 191),
    contexto: recortar(normalizarNombre(contexto), 191),
  };
}

export function llaveDe(c: ReturnType<typeof camposLlave>): string {
  return [c.nivel, c.claveArchivo, c.nombreArchivo, c.contexto].join('|');
}

export function llaveEquivalencia(
  nivel: NivelAdscripcion,
  clave: string,
  nombre: string,
  contexto: string,
): string {
  return llaveDe(camposLlave(nivel, clave, nombre, contexto));
}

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

export interface Titulos {
  dependencia: string;
  direccion: string;
  departamento: string;
}

export interface SalidaFila {
  // Ids para el DTO ('' = sin dato).
  dependenciaId: string;
  direccionId: string;
  departamentoId: string;
  errores: string[];
  // Equivalencias que usó el renglón (para guardar las confirmadas que sí se usaron).
  llaves: string[];
}

interface Resolucion {
  id: number | null; // 0 = ninguno
  pendiente: boolean;
}

interface Registro {
  item: EquivalenciaItem;
  resolucion: Resolucion;
  confirmada: boolean;
}

export class ResolutorAdscripcion {
  private readonly registros = new Map<string, Registro>();

  constructor(
    private readonly catalogos: Catalogos,
    // llave -> id del catálogo (0 = ninguno), de la tabla de equivalencias.
    private readonly guardadas: Map<string, number>,
    // llave -> id elegido por el usuario en esta carga.
    private readonly confirmadas: Map<string, number>,
  ) {}

  resolverFila(entrada: EntradaFila, titulos: Titulos): SalidaFila {
    const errores: string[] = [];
    const llaves: string[] = [];

    // --- Dependencia
    let dependenciaId: number | null = null;
    let contextoDependencia = '';
    let nombreDependencia = '';
    if (entrada.idDependencia !== '') {
      dependenciaId = Number(entrada.idDependencia);
      if (!Number.isInteger(dependenciaId)) dependenciaId = null;
      contextoDependencia = `#${entrada.idDependencia}`;
      nombreDependencia = contextoDependencia;
    } else if (entrada.dependencia !== '') {
      const r = this.resolver({
        nivel: 'dependencia',
        clave: entrada.cveDependencia,
        nombre: entrada.dependencia,
        contexto: '',
        padre: '',
        candidatos: this.catalogos.dependencias,
        permiteNinguno: false,
      });
      llaves.push(r.llave);
      contextoDependencia = entrada.dependencia;
      nombreDependencia = entrada.dependencia;
      if (r.resolucion.pendiente) {
        errores.push(
          mensajePendiente(titulos.dependencia, entrada.dependencia),
        );
      }
      dependenciaId = r.resolucion.id ?? r.sugerencia;
    }

    // --- Dirección
    const direccion = this.resolverHijo({
      nivel: 'direccion',
      idTexto: entrada.idDireccion,
      clave: entrada.cveDireccion,
      nombre: entrada.direccion,
      contexto: contextoDependencia,
      padre: nombreDependencia,
      titulo: titulos.direccion,
      candidatos: this.catalogos.direcciones.filter(
        (d) => dependenciaId === null || d.dependenciaId === dependenciaId,
      ),
      iguales: '',
      errores,
      llaves,
    });

    // --- Departamento
    // Con la dirección pendiente se usa la sugerida para acotar los departamentos.
    const direccionBase = direccion.id ?? direccion.sugerido;
    const departamento = this.resolverHijo({
      nivel: 'departamento',
      idTexto: entrada.idDepartamento,
      clave: entrada.cveDepartamento,
      nombre: entrada.departamento,
      contexto: `${contextoDependencia}>${entrada.direccion || entrada.idDireccion}`,
      padre: `${nombreDependencia} > ${entrada.direccion || entrada.idDireccion}`,
      titulo: titulos.departamento,
      candidatos: this.catalogos.departamentos.filter(
        (d) =>
          (dependenciaId === null || d.dependenciaId === dependenciaId) &&
          (direccionBase === null ||
            direccionBase === 0 ||
            d.direccionId === direccionBase),
      ),
      // Si el archivo lo pone en otra dirección, se busca en toda la dependencia.
      amplios: this.catalogos.departamentos.filter(
        (d) => dependenciaId === null || d.dependenciaId === dependenciaId,
      ),
      // Grupos parlamentarios: el departamento se llama igual que la dirección.
      iguales: entrada.direccion,
      errores,
      llaves,
    });

    const aTexto = (n: number | null) =>
      n === null || n === 0 ? '' : String(n);
    // Si el departamento elegido es de otra dirección del catálogo, manda el departamento.
    let direccionId = direccion.texto ?? aTexto(direccion.id);
    if (departamento.id) {
      const dep = this.catalogos.departamentos.find(
        (d) => d.id === departamento.id,
      );
      if (dep?.direccionId && dep.direccionId !== direccion.id) {
        direccionId = String(dep.direccionId);
      }
    }
    return {
      dependenciaId:
        dependenciaId === null ? entrada.idDependencia : String(dependenciaId),
      direccionId,
      departamentoId: departamento.texto ?? aTexto(departamento.id),
      errores,
      llaves,
    };
  }

  private resolverHijo(p: {
    nivel: NivelAdscripcion;
    idTexto: string;
    clave: string;
    nombre: string;
    contexto: string;
    padre: string;
    titulo: string;
    candidatos: ItemCatalogo[];
    amplios?: ItemCatalogo[];
    iguales: string;
    errores: string[];
    llaves: string[];
  }): { id: number | null; texto: string | null; sugerido: number | null } {
    if (p.idTexto !== '') {
      const n = Number(p.idTexto);
      return {
        id: Number.isInteger(n) ? n : null,
        texto: p.idTexto,
        sugerido: null,
      };
    }
    if (p.nombre === '') return { id: null, texto: '', sugerido: null };

    const r = this.resolver({
      nivel: p.nivel,
      clave: p.clave,
      nombre: p.nombre,
      contexto: p.contexto,
      padre: p.padre,
      candidatos: p.candidatos,
      amplios: p.amplios,
      permiteNinguno: true,
      igualA: p.iguales,
    });
    p.llaves.push(r.llave);
    if (r.resolucion.pendiente) {
      p.errores.push(mensajePendiente(p.titulo, p.nombre));
    }
    return { id: r.resolucion.id, texto: null, sugerido: r.sugerencia };
  }

  private resolver(p: {
    nivel: NivelAdscripcion;
    clave: string;
    nombre: string;
    contexto: string;
    padre: string;
    candidatos: ItemCatalogo[];
    amplios?: ItemCatalogo[];
    permiteNinguno: boolean;
    igualA?: string;
  }): { llave: string; resolucion: Resolucion; sugerencia: number | null } {
    const llave = llaveEquivalencia(p.nivel, p.clave, p.nombre, p.contexto);
    let registro = this.registros.get(llave);
    if (!registro) {
      registro = this.crearRegistro(llave, p);
      this.registros.set(llave, registro);
    }
    registro.item.renglones++;
    const sugerencia =
      registro.resolucion.id === null && registro.item.catalogoId
        ? registro.item.catalogoId
        : null;
    return { llave, resolucion: registro.resolucion, sugerencia };
  }

  private crearRegistro(
    llave: string,
    p: {
      nivel: NivelAdscripcion;
      clave: string;
      nombre: string;
      contexto: string;
      padre: string;
      candidatos: ItemCatalogo[];
      amplios?: ItemCatalogo[];
      permiteNinguno: boolean;
      igualA?: string;
    },
  ): Registro {
    const item: EquivalenciaItem = {
      nivel: p.nivel,
      clave: p.clave.trim(),
      nombre: p.nombre,
      contexto: recortar(normalizarNombre(p.contexto), 191),
      padre: p.padre,
      renglones: 0,
      estado: 'sin_coincidencia',
      catalogoId: null,
      opciones: [],
    };
    const decidida = (
      estado: EstadoEquivalencia,
      id: number,
      confirmada: boolean,
    ): Registro => {
      item.estado = estado;
      item.catalogoId = id;
      item.opciones = this.opciones(p, id);
      return { item, resolucion: { id, pendiente: false }, confirmada };
    };

    // 1. Lo que eligió el usuario en esta carga.
    const elegida = this.confirmadas.get(llave);
    if (
      elegida !== undefined &&
      (elegida === 0 ? p.permiteNinguno : this.existe(p.nivel, elegida))
    ) {
      return decidida('confirmada', elegida, true);
    }
    // 2. Lo que se confirmó en cargas anteriores.
    const guardada = this.guardadas.get(llave);
    if (
      guardada !== undefined &&
      (guardada === 0 ? p.permiteNinguno : this.existe(p.nivel, guardada))
    ) {
      return decidida('guardada', guardada, false);
    }

    // 3. Mismo nombre que en el catálogo.
    const exactas = p.candidatos.filter(
      (c) => puntaje(c.nombre, p.nombre) === 1,
    );
    if (exactas.length === 1) {
      item.estado = 'exacta';
      item.catalogoId = exactas[0].id;
      return {
        item,
        resolucion: { id: exactas[0].id, pendiente: false },
        confirmada: false,
      };
    }
    if (exactas.length > 1) {
      item.estado = 'ambigua';
      item.opciones = this.opciones(p, null, exactas);
      return {
        item,
        resolucion: { id: null, pendiente: true },
        confirmada: false,
      };
    }

    // 3b. Mismo nombre, pero en otra dirección de la misma dependencia: se sugiere.
    const fuera = (p.amplios ?? []).filter(
      (c) =>
        !p.candidatos.some((x) => x.id === c.id) &&
        puntaje(c.nombre, p.nombre) === 1,
    );
    if (fuera.length > 0) {
      item.estado = fuera.length === 1 ? 'sugerida' : 'ambigua';
      item.catalogoId = fuera.length === 1 ? fuera[0].id : null;
      item.opciones = this.opciones(p, item.catalogoId, fuera);
      return {
        item,
        resolucion: { id: null, pendiente: true },
        confirmada: false,
      };
    }

    // 4. Departamento que se llama igual que su dirección y el catálogo no tiene departamentos.
    if (
      p.nivel === 'departamento' &&
      p.permiteNinguno &&
      p.candidatos.length === 0 &&
      p.igualA &&
      compacta(p.igualA) === compacta(p.nombre)
    ) {
      item.estado = 'exacta';
      item.catalogoId = 0;
      return {
        item,
        resolucion: { id: 0, pendiente: false },
        confirmada: false,
      };
    }

    // 5. Lo más parecido, para que el usuario lo confirme.
    const mejor = this.alcance(p)
      .map((c) => ({ c, s: puntaje(c.nombre, p.nombre) }))
      .sort((a, b) => b.s - a.s)[0];
    if (mejor && mejor.s >= UMBRAL_SUGERENCIA) {
      item.estado = 'sugerida';
      item.catalogoId = mejor.c.id;
    }
    item.opciones = this.opciones(p, item.catalogoId);
    return {
      item,
      resolucion: { id: null, pendiente: true },
      confirmada: false,
    };
  }

  private lista(nivel: NivelAdscripcion): ItemCatalogo[] {
    return nivel === 'dependencia'
      ? this.catalogos.dependencias
      : nivel === 'direccion'
        ? this.catalogos.direcciones
        : this.catalogos.departamentos;
  }

  private existe(nivel: NivelAdscripcion, id: number): boolean {
    return this.lista(nivel).some((c) => c.id === id);
  }

  // Candidatos estrictos primero y, después, el resto de la dependencia.
  private alcance(p: {
    candidatos: ItemCatalogo[];
    amplios?: ItemCatalogo[];
  }): ItemCatalogo[] {
    const ids = new Set(p.candidatos.map((c) => c.id));
    return [
      ...p.candidatos,
      ...(p.amplios ?? []).filter((c) => !ids.has(c.id)),
    ];
  }

  // Opciones del selector, de más a menos parecida; siempre incluye la elegida.
  private opciones(
    p: {
      nombre: string;
      candidatos: ItemCatalogo[];
      amplios?: ItemCatalogo[];
      nivel: NivelAdscripcion;
    },
    elegida: number | null,
    forzadas?: ItemCatalogo[],
  ): OpcionCatalogo[] {
    const base = forzadas ?? this.alcance(p);
    const ordenadas = base
      .map((c) => ({ c, s: puntaje(c.nombre, p.nombre) }))
      .sort((a, b) => b.s - a.s || a.c.nombre.localeCompare(b.c.nombre))
      .slice(0, MAX_OPCIONES)
      .map(({ c }) => ({ id: c.id, nombre: c.nombre.trim() }));
    if (elegida && !ordenadas.some((o) => o.id === elegida)) {
      const extra = this.lista(p.nivel).find((c) => c.id === elegida);
      if (extra) {
        ordenadas.unshift({ id: extra.id, nombre: extra.nombre.trim() });
      }
    }
    return ordenadas;
  }

  equivalencias(): EquivalenciaItem[] {
    const orden = { dependencia: 0, direccion: 1, departamento: 2 };
    return [...this.registros.values()]
      .map((r) => r.item)
      .sort(
        (a, b) =>
          orden[a.nivel] - orden[b.nivel] || a.nombre.localeCompare(b.nombre),
      );
  }

  // Las que confirmó el usuario en esta carga y usó algún renglón válido.
  paraGuardar(llavesUsadas: Set<string>): EquivalenciaConfirmada[] {
    const salida: EquivalenciaConfirmada[] = [];
    for (const [llave, r] of this.registros) {
      if (!r.confirmada || !llavesUsadas.has(llave)) continue;
      salida.push({
        nivel: r.item.nivel,
        clave: r.item.clave,
        nombre: r.item.nombre,
        contexto: r.item.contexto,
        catalogoId: r.item.catalogoId ?? 0,
      });
    }
    return salida;
  }
}

function mensajePendiente(titulo: string, valor: string): string {
  return `${titulo} "${valor}" no coincide con el catálogo: confírmala en la tabla de equivalencias`;
}
