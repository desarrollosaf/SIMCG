export const LUGAR_RED_INTERNA = 'Red interna';
export const LUGAR_DESCONOCIDO = 'Desconocido';

/** Una entrada del catálogo de lugares: IP exacta o rango CIDR IPv4. */
export interface EntradaLugar {
  nombre: string;
  ipORango: string;
}

// Redes privadas (RFC 1918): si la IP no está en el catálogo, se reporta como red interna.
const REDES_INTERNAS = ['192.168.0.0/16', '10.0.0.0/8', '172.16.0.0/12'];

/** "1.1.1.1, 2.2.2.2" -> ['1.1.1.1', '2.2.2.2'] (para la carga inicial desde el .env). */
export const listaDeIps = (valor: string | undefined | null): string[] =>
  (valor ?? '')
    .split(',')
    .map((ip) => ip.trim())
    .filter(Boolean);

/** "187.1.2.3" -> número de 32 bits sin signo; null si no es una IPv4 válida. */
export function ipv4ANumero(ip: string): number | null {
  const partes = ip.split('.');
  if (partes.length !== 4) return null;
  let numero = 0;
  for (const parte of partes) {
    if (!/^\d{1,3}$/.test(parte)) return null;
    const valor = Number(parte);
    if (valor > 255) return null;
    numero = numero * 256 + valor;
  }
  return numero;
}

interface RangoIpv4 {
  base: number;
  prefijo: number;
}

/** "10.0.0.0/8" -> rango; una IP sola equivale a /32. Null si no es válido. */
export function leerRango(valor: string): RangoIpv4 | null {
  const [ip, prefijoTexto, ...resto] = valor.trim().split('/');
  if (resto.length) return null;
  const numero = ipv4ANumero(ip);
  if (numero === null) return null;
  if (prefijoTexto === undefined) return { base: numero, prefijo: 32 };
  if (!/^\d{1,2}$/.test(prefijoTexto)) return null;
  const prefijo = Number(prefijoTexto);
  if (prefijo > 32) return null;
  return { base: numero, prefijo };
}

/** Es una IPv4 exacta o un rango CIDR IPv4 válido. */
export const esIpOCidr = (valor: string): boolean => leerRango(valor) !== null;

function contiene(rango: RangoIpv4, ip: number): boolean {
  if (rango.prefijo === 0) return true;
  const tamano = 2 ** (32 - rango.prefijo);
  return Math.floor(rango.base / tamano) === Math.floor(ip / tamano);
}

/**
 * Lugar de una conexión según su IP: primero el catálogo (IP exacta y luego el
 * rango CIDR más específico), después las redes privadas y, si no, «Desconocido».
 */
export function resolverLugar(
  ip: string | null | undefined,
  catalogo: EntradaLugar[],
): string {
  if (!ip) return LUGAR_DESCONOCIDO;
  const exacta = catalogo.find((e) => e.ipORango.trim() === ip);
  if (exacta) return exacta.nombre;

  const numero = ipv4ANumero(ip);
  if (numero === null) return LUGAR_DESCONOCIDO;

  let mejor: { nombre: string; prefijo: number } | null = null;
  for (const entrada of catalogo) {
    const rango = leerRango(entrada.ipORango);
    if (!rango || !contiene(rango, numero)) continue;
    if (!mejor || rango.prefijo > mejor.prefijo) {
      mejor = { nombre: entrada.nombre, prefijo: rango.prefijo };
    }
  }
  if (mejor) return mejor.nombre;

  const interna = REDES_INTERNAS.some((red) =>
    contiene(leerRango(red) as RangoIpv4, numero),
  );
  return interna ? LUGAR_RED_INTERNA : LUGAR_DESCONOCIDO;
}
