import {
  CAMPOS_OCULTOS,
  CAMPOS_OCULTOS_EN_ALTA,
  Catalogos,
  esVacio,
  etiquetaCampo,
  traducirValor,
} from './campos-auditoria';
import {
  ACCIONES_FILTRO,
  AccionFiltro,
  TIPO_DECLARACION,
  TIPO_SERVIDOR,
  TIPO_USUARIO,
} from '../auditoria/tipos';

/** Renglón de la tabla audits tal como lo lee la pantalla. */
export interface RegistroAudit {
  id: number;
  userId: number | null;
  event: string;
  auditableType: string;
  auditableId: number;
  oldValues: string | null;
  newValues: string | null;
  ipAddress: string | null;
  createdAt: Date | string | null;
}

export interface PersonaAudit {
  nombre: string;
  primerApellido: string;
  segundoApellido?: string | null;
  curp?: string | null;
}

/** Registros del mismo usuario, registro, acción y segundo: un solo movimiento. */
export interface GrupoAudit {
  clave: string;
  registros: RegistroAudit[];
}

/** Lo que dijo el usuario al guardar (activity_log): sirve para mostrar el motivo. */
export interface MotivoAudit {
  tipo: string;
  sujetoId: number;
  usuarioId: number;
  tiempo: number;
  motivo: string;
}

export interface ContextoMovimientos {
  /** Quien hizo el movimiento, por id de usuario. */
  actores: Map<number, PersonaAudit>;
  servidores: Map<number, PersonaAudit & { id: number }>;
  declaraciones: Map<number, { servidorId: number; tipoMovimientoId: number }>;
  /** Servidor público de cada usuario del sistema. */
  servidorDeUsuario: Map<number, number | null>;
  catalogos: Catalogos;
  motivos: MotivoAudit[];
}

export interface CambioMovimiento {
  campo: string;
  /** null en altas (solo hay valor nuevo). */
  antes: string | null;
  /** null en bajas (solo hay valor anterior). */
  despues: string | null;
}

export interface SujetoMovimiento {
  id: number | null;
  nombre: string;
  curp: string | null;
}

export interface MovimientoAuditoria {
  /** Id del último registro agrupado (identifica al movimiento). */
  id: number;
  ids: number[];
  fecha: string | null;
  evento: string;
  accion: AccionFiltro | null;
  usuarioId: number | null;
  usuario: string;
  nombre: string;
  primerApellido: string;
  /** «Ana Pérez cambió 2 datos de JUAN LÓPEZ GARCÍA». */
  frase: string;
  sujeto: SujetoMovimiento | null;
  cambios: CambioMovimiento[];
  motivo: string | null;
  ip: string | null;
}

type Valores = Record<string, unknown>;

const TOLERANCIA_MOTIVO_MS = 2000;

const TIPOS_DECLARACION: Record<number, string> = {
  1: 'inicial',
  2: 'inicial',
  3: 'de modificación',
  4: 'de conclusión',
  5: 'de intereses',
};

const ACTAS: Record<string, string> = {
  inicial: 'declaraciones iniciales',
  modificacion: 'declaraciones de modificación',
  conclusion: 'declaraciones de conclusión',
};

const segundoDe = (fecha: Date | string | null): number | null => {
  if (!fecha) return null;
  const tiempo = new Date(fecha).getTime();
  return Number.isNaN(tiempo) ? null : Math.floor(tiempo / 1000);
};

/** Une los registros de un mismo usuario, registro, acción y segundo. Más reciente primero. */
export function agruparRegistros(registros: RegistroAudit[]): GrupoAudit[] {
  const grupos = new Map<string, GrupoAudit>();
  const ordenados = [...registros].sort((a, b) => a.id - b.id);
  for (const r of ordenados) {
    const clave = [
      r.userId ?? '',
      r.auditableType,
      r.auditableId,
      r.event,
      segundoDe(r.createdAt) ?? '',
    ].join('|');
    const grupo = grupos.get(clave) ?? { clave, registros: [] };
    grupo.registros.push(r);
    grupos.set(clave, grupo);
  }
  const ultimo = (g: GrupoAudit) => g.registros[g.registros.length - 1];
  return [...grupos.values()].sort((a, b) => {
    const dif =
      (segundoDe(ultimo(b).createdAt) ?? 0) -
      (segundoDe(ultimo(a).createdAt) ?? 0);
    return dif !== 0 ? dif : ultimo(b).id - ultimo(a).id;
  });
}

/** old_values / new_values (JSON como texto) -> objeto; "[]" o texto inválido son vacío. */
export function leerJson(texto: string | null): Valores {
  if (!texto) return {};
  try {
    const datos: unknown = JSON.parse(texto);
    return datos && typeof datos === 'object' && !Array.isArray(datos)
      ? (datos as Valores)
      : {};
  } catch {
    return {};
  }
}

/** Texto de un valor suelto de la bitácora (los objetos no se muestran). */
const aTexto = (valor: unknown): string =>
  typeof valor === 'string' ||
  typeof valor === 'number' ||
  typeof valor === 'boolean'
    ? String(valor)
    : '';

const igual = (a: unknown, b: unknown): boolean =>
  aTexto(a).trim() === aTexto(b).trim();

/**
 * Cambios netos de un grupo: por campo, el primer valor anterior y el último nuevo.
 * Si un campo vuelve a su valor original (p. ej. se activó y se desactivó), no aparece.
 */
export function cambiosDelGrupo(
  grupo: GrupoAudit,
  catalogos: Catalogos,
): CambioMovimiento[] {
  const evento = grupo.registros[0].event;
  const traducir = (campo: string, valor: unknown) =>
    traducirValor(campo, valor, catalogos);

  if (evento === 'created' || evento === 'deleted') {
    const alta = evento === 'created';
    const ocultos = alta ? CAMPOS_OCULTOS_EN_ALTA : CAMPOS_OCULTOS;
    const valores = leerJson(
      alta ? grupo.registros[0].newValues : grupo.registros[0].oldValues,
    );
    return Object.entries(valores)
      .filter(([campo, valor]) => !ocultos.has(campo) && !esVacio(valor))
      .map(([campo, valor]) => ({
        campo: etiquetaCampo(campo),
        antes: alta ? null : traducir(campo, valor),
        despues: alta ? traducir(campo, valor) : null,
      }));
  }

  if (evento !== 'updated') return [];

  const netos = new Map<string, { antes: unknown; despues: unknown }>();
  for (const r of grupo.registros) {
    const antes = leerJson(r.oldValues);
    const despues = leerJson(r.newValues);
    for (const campo of new Set([
      ...Object.keys(antes),
      ...Object.keys(despues),
    ])) {
      if (CAMPOS_OCULTOS.has(campo)) continue;
      const previo = netos.get(campo);
      netos.set(campo, {
        antes: previo ? previo.antes : antes[campo],
        despues: despues[campo],
      });
    }
  }
  return [...netos.entries()]
    .filter(([, v]) => !igual(v.antes, v.despues))
    .map(([campo, v]) => ({
      campo: etiquetaCampo(campo),
      antes: traducir(campo, v.antes),
      despues: traducir(campo, v.despues),
    }));
}

const nombreCompleto = (p: PersonaAudit): string =>
  [p.nombre, p.primerApellido, p.segundoApellido]
    .map((parte) => parte?.trim())
    .filter(Boolean)
    .join(' ');

const capitalizar = (texto: string): string =>
  texto
    .toLocaleLowerCase('es')
    .replace(
      /(^|\s)(\S)/g,
      (_m, espacio: string, letra: string) =>
        `${espacio}${letra.toLocaleUpperCase('es')}`,
    );

/** Servidor público al que se refiere el movimiento (null si no tiene uno). */
export function sujetoDelGrupo(
  grupo: GrupoAudit,
  ctx: ContextoMovimientos,
): SujetoMovimiento | null {
  const primero = grupo.registros[0];
  let servidorId: number | null;
  if (primero.auditableType === TIPO_SERVIDOR) {
    servidorId = primero.auditableId;
  } else if (primero.auditableType === TIPO_DECLARACION) {
    servidorId = ctx.declaraciones.get(primero.auditableId)?.servidorId ?? null;
  } else if (primero.auditableType === TIPO_USUARIO) {
    servidorId = ctx.servidorDeUsuario.get(primero.auditableId) ?? null;
  } else {
    return null;
  }

  const servidor = servidorId !== null ? ctx.servidores.get(servidorId) : null;
  if (servidor) {
    return {
      id: servidor.id,
      nombre: nombreCompleto(servidor),
      curp: servidor.curp ?? null,
    };
  }

  // El registro ya no existe: lo que se pueda leer del propio movimiento.
  if (primero.auditableType === TIPO_SERVIDOR) {
    const valores = leerJson(primero.newValues ?? primero.oldValues);
    const persona = {
      nombre: aTexto(valores['nombre']),
      primerApellido: aTexto(valores['primer_apellido']),
      segundoApellido: aTexto(valores['segundo_apellido']),
    };
    const nombre = nombreCompleto(persona);
    if (nombre) {
      return {
        id: servidorId,
        nombre,
        curp: valores['curp'] ? aTexto(valores['curp']) : null,
      };
    }
  }
  return servidorId !== null
    ? { id: servidorId, nombre: `Servidor público ${servidorId}`, curp: null }
    : null;
}

/** «inicial», «de modificación»… según el tipo de movimiento de la declaración. */
export function tipoDeDeclaracion(
  tipoMovimientoId: number | null | undefined,
  catalogos: Catalogos,
): string {
  if (!tipoMovimientoId) return '';
  return (
    TIPOS_DECLARACION[tipoMovimientoId] ??
    catalogos.tipoMovimiento.get(tipoMovimientoId)?.toLocaleLowerCase('es') ??
    ''
  );
}

const plural = (n: number, uno: string, varios: string): string =>
  `${n} ${n === 1 ? uno : varios}`;

/** Lo que hizo el usuario, sin su nombre: «cambió 2 datos de JUAN LÓPEZ». */
export function accionDelGrupo(
  grupo: GrupoAudit,
  sujeto: SujetoMovimiento | null,
  cambios: CambioMovimiento[],
  ctx: ContextoMovimientos,
): string {
  const primero = grupo.registros[0];
  const ultimo = grupo.registros[grupo.registros.length - 1];
  const nuevos = leerJson(ultimo.newValues);
  const quien = sujeto?.nombre ?? 'un servidor público';
  const esDeclaracion = primero.auditableType === TIPO_DECLARACION;
  const tipo = esDeclaracion
    ? tipoDeDeclaracion(
        ctx.declaraciones.get(primero.auditableId)?.tipoMovimientoId ??
          Number(leerJson(primero.newValues)['tipo_movimiento_id'] ?? 0),
        ctx.catalogos,
      )
    : '';
  const declaracion = tipo ? `declaración ${tipo}` : 'declaración';

  switch (primero.event) {
    case 'created':
      return esDeclaracion
        ? `registró la ${declaracion} de ${quien}`
        : `dio de alta a ${quien}`;
    case 'deleted':
      return esDeclaracion
        ? `eliminó la ${declaracion} de ${quien}`
        : `dio de baja a ${quien}`;
    case 'updated': {
      if (cambios.length === 0) {
        return esDeclaracion
          ? `guardó la ${declaracion} de ${quien} sin cambios`
          : `guardó los datos de ${quien} sin cambios`;
      }
      if (
        esDeclaracion &&
        cambios.length === 1 &&
        cambios[0].campo === 'Obligado a declarar'
      ) {
        return cambios[0].despues === 'Sí'
          ? `marcó como obligada la ${declaracion} de ${quien}`
          : `marcó como no obligada la ${declaracion} de ${quien}`;
      }
      const datos = plural(cambios.length, 'dato', 'datos');
      return esDeclaracion
        ? `cambió ${datos} de la ${declaracion} de ${quien}`
        : `cambió ${datos} de ${quien}`;
    }
    case 'login':
      return 'inició sesión';
    case 'login_failed':
      return 'intentó iniciar sesión sin éxito';
    case 'access_granted':
      return `dio acceso al sistema a ${quien}${
        nuevos['rol'] ? ` con el rol ${aTexto(nuevos['rol'])}` : ''
      }`;
    case 'access_revoked':
      return `quitó el acceso al sistema a ${quien}`;
    case 'role_changed': {
      const antes = leerJson(primero.oldValues)['rol'];
      return `cambió el rol de ${quien}${antes ? ` de ${aTexto(antes)}` : ''} a ${aTexto(nuevos['rol'])}`.trim();
    }
    case 'acta_uploaded': {
      const tipoActa = ACTAS[aTexto(nuevos['tipo'])] ?? 'declaraciones';
      return `subió el acta de cierre de ${tipoActa} del año ${aTexto(nuevos['anio'])}`.trim();
    }
    case 'oficio_generated': {
      const oficio =
        nuevos['oficio'] === 'remision' ? 'de remisión' : 'preventivo';
      const folio = nuevos['folio']
        ? ` (folio ${aTexto(nuevos['folio'])})`
        : '';
      return `generó el oficio ${oficio}${folio} para ${quien}`;
    }
    case 'notification_sent': {
      const total = Number(nuevos['total'] ?? 0);
      const enviados = Number(nuevos['enviados'] ?? total);
      return `envió la notificación «${aTexto(nuevos['encabezado'])}» a ${enviados} de ${plural(total, 'servidor público', 'servidores públicos')}`;
    }
    default:
      return `registró «${primero.event}»`;
  }
}

function accionDeEvento(evento: string): AccionFiltro | null {
  for (const [accion, eventos] of Object.entries(ACCIONES_FILTRO)) {
    if ((eventos as readonly string[]).includes(evento)) {
      return accion as AccionFiltro;
    }
  }
  return null;
}

function motivoDel(grupo: GrupoAudit, ctx: ContextoMovimientos): string | null {
  const primero = grupo.registros[0];
  if (primero.event !== 'updated' && primero.event !== 'deleted') return null;
  const tiempo = (segundoDe(primero.createdAt) ?? 0) * 1000;
  const encontrado = ctx.motivos.find(
    (m) =>
      m.tipo === primero.auditableType &&
      m.sujetoId === primero.auditableId &&
      m.usuarioId === primero.userId &&
      Math.abs(m.tiempo - tiempo) <= TOLERANCIA_MOTIVO_MS,
  );
  return encontrado?.motivo ?? null;
}

/** Arma lo que muestra la pantalla para un grupo de registros. */
export function armarMovimiento(
  grupo: GrupoAudit,
  ctx: ContextoMovimientos,
): MovimientoAuditoria {
  const primero = grupo.registros[0];
  const ultimo = grupo.registros[grupo.registros.length - 1];
  const actor =
    primero.userId !== null ? ctx.actores.get(primero.userId) : null;
  const nombre = actor?.nombre ?? '';
  const primerApellido = actor?.primerApellido ?? '';
  const usuario = [nombre, primerApellido].filter(Boolean).join(' ');

  const sujeto = sujetoDelGrupo(grupo, ctx);
  const cambios = cambiosDelGrupo(grupo, ctx.catalogos);
  const accion = accionDelGrupo(grupo, sujeto, cambios, ctx);
  const actorTexto = usuario ? capitalizar(usuario) : 'Un usuario desconocido';
  const fecha = ultimo.createdAt ? new Date(ultimo.createdAt) : null;

  return {
    id: ultimo.id,
    ids: grupo.registros.map((r) => r.id),
    fecha: fecha && !Number.isNaN(fecha.getTime()) ? fecha.toISOString() : null,
    evento: primero.event,
    accion: accionDeEvento(primero.event),
    usuarioId: primero.userId,
    usuario,
    nombre,
    primerApellido,
    frase: `${actorTexto} ${accion}`,
    sujeto,
    cambios,
    motivo: motivoDel(grupo, ctx),
    ip: primero.ipAddress,
  };
}
