/**
 * Lectura de fechas escritas a mano (campos de fecha y de periodo).
 * Funciones puras: devuelven «AAAA-MM-DD» o null cuando el texto no se entiende
 * o la fecha no existe en el calendario.
 */

const dos = (n: number): string => String(n).padStart(2, '0');

/** Arma «AAAA-MM-DD» solo si el día existe (p. ej. rechaza 31/02). */
function armar(anio: number, mes: number, dia: number): string | null {
  if (mes < 1 || mes > 12 || dia < 1 || anio < 1) return null;
  const f = new Date(anio, mes - 1, dia);
  if (f.getFullYear() !== anio || f.getMonth() !== mes - 1 || f.getDate() !== dia) return null;
  return `${String(anio).padStart(4, '0')}-${dos(mes)}-${dos(dia)}`;
}

/** Año de 2 dígitos = 20xx; de 4 dígitos, tal cual. */
const anioCompleto = (texto: string): number =>
  texto.length === 2 ? 2000 + Number(texto) : Number(texto);

/**
 * Acepta día-mes-año con separador `/`, `-`, `.` o sin separador (ddmmaa, ddmmaaaa),
 * año de 2 o 4 dígitos (2 dígitos = 20xx), y también «aaaa-mm-dd» (o aaaammdd).
 */
export function parsearFechaEscrita(texto: string | null | undefined): string | null {
  const t = (texto ?? '').trim();
  if (!t) return null;

  let m = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$/.exec(t);
  if (m) return armar(Number(m[1]), Number(m[2]), Number(m[3]));

  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/.exec(t);
  if (m) return armar(anioCompleto(m[3]), Number(m[2]), Number(m[1]));

  if (/^\d{8}$/.test(t)) {
    // ddmmaaaa y, si no existe esa fecha, aaaammdd.
    return (
      armar(Number(t.slice(4)), Number(t.slice(2, 4)), Number(t.slice(0, 2))) ??
      armar(Number(t.slice(0, 4)), Number(t.slice(4, 6)), Number(t.slice(6)))
    );
  }
  if (/^\d{6}$/.test(t)) {
    return armar(anioCompleto(t.slice(4)), Number(t.slice(2, 4)), Number(t.slice(0, 2)));
  }
  return null;
}

/** Dos textos de fecha → par de fechas, o null si alguno no se entiende. */
function parDeFechas(a: string, b: string): { inicio: string; fin: string } | null {
  const inicio = parsearFechaEscrita(a);
  const fin = parsearFechaEscrita(b);
  return inicio && fin ? { inicio, fin } : null;
}

/**
 * Lee un periodo escrito: dos fechas separadas por espacios y/o `-`, `–`, `—`, `a`, `al`
 * (p. ej. «18-08-26 11-12-26», «18/08/2026 - 11/12/2026», «18082026 11122026»).
 * No valida el orden: eso lo decide quien lo usa.
 */
export function parsearRangoEscrito(
  texto: string | null | undefined,
): { inicio: string; fin: string } | null {
  const t = (texto ?? '').trim().toLowerCase();
  if (!t) return null;

  // Separador explícito rodeado de espacios: « - », « – », « — », « a », « al ».
  let trozos = t.split(/\s+(?:-|–|—|a|al)\s+/);
  if (trozos.length === 2) return parDeFechas(trozos[0], trozos[1]);

  // Raya larga o media pegada a las fechas.
  trozos = t.split(/\s*[–—]\s*/);
  if (trozos.length === 2) return parDeFechas(trozos[0], trozos[1]);

  // Solo espacios.
  trozos = t.split(/\s+/);
  if (trozos.length === 2) return parDeFechas(trozos[0], trozos[1]);

  // Guion pegado a las fechas: se prueba cada guion como punto de corte.
  if (trozos.length === 1) {
    for (let i = 1; i < t.length - 1; i++) {
      if (t[i] !== '-') continue;
      const par = parDeFechas(t.slice(0, i), t.slice(i + 1));
      if (par) return par;
    }
  }
  return null;
}

/** «AAAA-MM-DD» → «dd-mm-aaaa», el formato que muestran los campos escribibles. */
export function formatearFechaEscrita(iso: string | null | undefined): string {
  if (!iso) return '';
  const [a, m, d] = iso.split('-');
  return `${d}-${m}-${a}`;
}

const SEPARADOR = /[\s/.\-–—]/;
const LIMITE_GRUPO = [2, 2, 4];

/**
 * Máscara de escritura «dd-mm-aa» (o «dd-mm-aa - dd-mm-aa» con `rango`): a partir de lo
 * que hay en el campo conserva solo los dígitos y pone los separadores solos.
 *
 * - El año es de 2 dígitos; si empieza con «20» y siguen más dígitos, se toma de 4.
 * - En un periodo, al completar la primera fecha se pasa solo a la segunda («18-08-26 - »).
 * - Los separadores escritos (`/`, `-`, `.`, espacio) cierran el grupo en curso.
 * - `borrando` evita volver a poner los separadores sobrantes, para que Retroceso avance.
 */
export function enmascararFecha(
  texto: string,
  opciones: { rango?: boolean; borrando?: boolean } = {},
): string {
  const rango = !!opciones.rango;
  const borrando = !!opciones.borrando;
  const crudo = borrando ? texto.replace(/[^\d]+$/, '') : texto;

  // fechas[i][g] = dígitos del grupo g (día, mes, año) de la fecha i.
  const fechas: string[][] = [['', '', '']];
  let f = 0;
  let g = 0;
  let abierta = false; // la segunda fecha ya se empezó (aunque esté vacía)

  const siguienteFecha = (): void => {
    fechas.push(['', '', '']);
    f = 1;
    g = 0;
    abierta = true;
  };
  const anioCompleto = (): boolean => {
    const a = fechas[f][2];
    return a.length === 4 || (a.length === 2 && !a.startsWith('20'));
  };

  for (const c of crudo) {
    if (/\d/.test(c)) {
      if (fechas[f][g].length >= LIMITE_GRUPO[g]) {
        if (g < 2) g++;
        else if (rango && f === 0) siguienteFecha();
        else continue;
      }
      fechas[f][g] += c;
      if (!borrando && rango && f === 0 && g === 2 && anioCompleto()) siguienteFecha();
    } else if (SEPARADOR.test(c)) {
      const actual = fechas[f][g];
      if (!actual) continue;
      if (g < 2) {
        if (actual.length === 1) fechas[f][g] = `0${actual}`;
        g++;
      } else if (actual.length >= 2 && rango && f === 0) {
        siguienteFecha();
      }
    }
  }

  const dibujar = (i: number): string => {
    const [d, m, a] = fechas[i];
    const enCurso = i === f;
    let s = d;
    if (m) s += `-${m}`;
    else if (enCurso && g === 1 && d) s += '-';
    if (a) s += `-${a}`;
    else if (enCurso && g === 2 && m) s += '-';
    return s;
  };

  let salida = dibujar(0);
  if (abierta) salida += ` - ${dibujar(1)}`;
  return salida;
}
