// Campos de la carga de servidores y sus posibles títulos de columna. El archivo
// se lee por título (no por posición), así que el orden de las columnas no importa.

export interface CampoCarga {
  clave: string;
  etiqueta: string;
  requerido: boolean;
  // Títulos aceptados (sin normalizar; se normalizan al comparar).
  sinonimos: string[];
}

export const CAMPOS_SERVIDORES: CampoCarga[] = [
  {
    clave: 'nombre',
    etiqueta: 'Nombre',
    requerido: true,
    sinonimos: ['nombre', 'nombres', 'nombre(s)'],
  },
  {
    clave: 'primer_apellido',
    etiqueta: 'Primer apellido',
    requerido: true,
    sinonimos: ['primer apellido', 'apellido paterno', 'ap paterno'],
  },
  {
    clave: 'segundo_apellido',
    etiqueta: 'Segundo apellido',
    requerido: false,
    sinonimos: ['segundo apellido', 'apellido materno', 'ap materno'],
  },
  {
    clave: 'curp',
    etiqueta: 'CURP',
    requerido: true,
    sinonimos: ['curp', 'c.u.r.p'],
  },
  {
    clave: 'rfc',
    etiqueta: 'RFC',
    requerido: true,
    sinonimos: ['rfc', 'r.f.c.'],
  },
  {
    clave: 'homoclave',
    etiqueta: 'Homoclave',
    requerido: true,
    sinonimos: ['homoclave', 'homcve', 'homo clave', 'hom cve'],
  },
  {
    clave: 'fecha_inicio',
    etiqueta: 'Fecha de inicio',
    requerido: true,
    sinonimos: ['fecha inicio', 'fecha de inicio'],
  },
  {
    clave: 'cargo',
    etiqueta: 'Cargo',
    requerido: true,
    sinonimos: ['cargo', 'puesto'],
  },
  {
    clave: 'nivel_cargo',
    etiqueta: 'Nivel del cargo',
    requerido: true,
    sinonimos: [
      'nivel cargo',
      'nivel del cargo',
      'nivel del empleo',
      'nivel empleo',
      'nivel',
    ],
  },
  {
    clave: 'cve_issemym',
    etiqueta: 'Clave ISSEMYM',
    requerido: false,
    sinonimos: ['cve issemym', 'cve. issemym', 'issemym', 'clave issemym'],
  },
  {
    clave: 'cve_dependencia',
    etiqueta: 'Clave de la dependencia (del archivo)',
    requerido: false,
    sinonimos: ['cve dependencia', 'clave dependencia'],
  },
  {
    clave: 'dependencia',
    etiqueta: 'Dependencia',
    requerido: true,
    sinonimos: [
      'dependencia',
      'nombre dependencia',
      'nombre de la dependencia',
    ],
  },
  {
    clave: 'dependencia_id',
    etiqueta: 'Id de la dependencia (catálogo)',
    requerido: false,
    sinonimos: ['dependencia id', 'id dependencia'],
  },
  {
    clave: 'cve_direccion',
    etiqueta: 'Clave de la dirección (del archivo)',
    requerido: false,
    sinonimos: ['cve direccion', 'clave direccion'],
  },
  {
    clave: 'direccion',
    etiqueta: 'Dirección',
    requerido: false,
    sinonimos: ['direccion', 'nombre direccion', 'nombre de la direccion'],
  },
  {
    clave: 'direccion_id',
    etiqueta: 'Id de la dirección (catálogo)',
    requerido: false,
    sinonimos: ['direccion id', 'id direccion'],
  },
  {
    clave: 'cve_departamento',
    etiqueta: 'Clave del departamento (del archivo)',
    requerido: false,
    sinonimos: ['cve departamento', 'clave departamento'],
  },
  {
    clave: 'departamento',
    etiqueta: 'Departamento',
    requerido: false,
    sinonimos: [
      'departamento',
      'nombre departamento',
      'nombre del departamento',
    ],
  },
  {
    clave: 'departamento_id',
    etiqueta: 'Id del departamento (catálogo)',
    requerido: false,
    sinonimos: ['departamento id', 'id departamento'],
  },
  {
    clave: 'honorarios',
    etiqueta: 'Honorarios',
    requerido: true,
    sinonimos: [
      'honorarios',
      'esta contratado por honorarios',
      'contratado por honorarios',
      'por honorarios',
    ],
  },
  {
    clave: 'tipo_movimiento',
    etiqueta: 'Tipo de movimiento',
    requerido: true,
    sinonimos: ['tipo movimiento', 'tipo mov', 'tipo de movimiento'],
  },
  {
    clave: 'fecha_movimiento',
    etiqueta: 'Fecha del movimiento',
    requerido: true,
    sinonimos: ['fecha movimiento', 'fecha de movimiento'],
  },
  {
    clave: 'obligado',
    etiqueta: 'Obligado a declarar',
    requerido: false,
    sinonimos: ['obligado', 'obligado a declarar'],
  },
];

// Sin acentos, en mayúsculas, sin puntos y con espacios simples:
// "C.U.R.P" -> "CURP", "CVE. DIRECCIÓN" -> "CVE DIRECCION", "nivel_empleo" -> "NIVEL EMPLEO".
export function normalizarTitulo(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/\./g, '')
    .replace(/[^A-Z0-9Ñ]+/g, ' ')
    .trim();
}

const SINONIMOS = new Map<string, string>();
for (const campo of CAMPOS_SERVIDORES) {
  for (const s of [campo.clave, ...campo.sinonimos]) {
    const llave = normalizarTitulo(s);
    if (!SINONIMOS.has(llave)) SINONIMOS.set(llave, campo.clave);
  }
}

// Campo que corresponde a un título, o null si no se reconoce.
export function campoDeTitulo(titulo: string): string | null {
  return SINONIMOS.get(normalizarTitulo(titulo)) ?? null;
}

// Mapeo campo -> índice de columna. null = sin columna.
export type Mapeo = Record<string, number | null>;

// Reconoce las columnas por su título; la primera que coincide con un campo gana.
export function detectarMapeo(encabezados: string[]): Mapeo {
  const mapeo: Mapeo = {};
  for (const campo of CAMPOS_SERVIDORES) mapeo[campo.clave] = null;
  encabezados.forEach((titulo, indice) => {
    const clave = campoDeTitulo(titulo);
    if (clave && mapeo[clave] === null) mapeo[clave] = indice;
  });
  return mapeo;
}

// Campos obligatorios sin columna. La dependencia se acepta por nombre o por id.
export function camposFaltantes(mapeo: Mapeo): string[] {
  return CAMPOS_SERVIDORES.filter((c) => {
    if (!c.requerido || mapeo[c.clave] !== null) return false;
    if (c.clave === 'dependencia') return mapeo['dependencia_id'] === null;
    return true;
  }).map((c) => c.clave);
}

// Parecido (0 a 1) entre dos textos por pares de letras (coeficiente de Dice).
export function parecido(a: string, b: string): number {
  const x = a.replace(/ /g, '');
  const y = b.replace(/ /g, '');
  if (!x || !y) return 0;
  if (x === y) return 1;
  if (x.length < 2 || y.length < 2) return 0;
  const pares = new Map<string, number>();
  for (let i = 0; i < x.length - 1; i++) {
    const p = x.slice(i, i + 2);
    pares.set(p, (pares.get(p) ?? 0) + 1);
  }
  let comunes = 0;
  for (let i = 0; i < y.length - 1; i++) {
    const p = y.slice(i, i + 2);
    const n = pares.get(p) ?? 0;
    if (n > 0) {
      pares.set(p, n - 1);
      comunes++;
    }
  }
  return (2 * comunes) / (x.length - 1 + (y.length - 1));
}

// Columna del archivo que probablemente corresponde a un campo faltante (o null).
export function sugerirColumna(
  campo: CampoCarga,
  encabezados: string[],
  usadas: Set<number>,
): number | null {
  const objetivos = [campo.clave, campo.etiqueta, ...campo.sinonimos].map(
    normalizarTitulo,
  );
  let mejor: number | null = null;
  let mejorPuntaje = 0.5;
  encabezados.forEach((titulo, indice) => {
    if (usadas.has(indice)) return;
    const t = normalizarTitulo(titulo);
    if (!t) return;
    for (const o of objetivos) {
      const puntaje = parecido(t, o);
      if (puntaje > mejorPuntaje) {
        mejorPuntaje = puntaje;
        mejor = indice;
      }
    }
  });
  return mejor;
}
