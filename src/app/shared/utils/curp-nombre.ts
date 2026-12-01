// Validación de la CURP contra los nombres, según el Instructivo normativo
// para la asignación de la CURP (RENAPO). Función pura, sin dependencias.

export interface DatosCurp {
  curp: string;
  nombre: string;
  primerApellido: string;
  segundoApellido?: string | null;
  // Date (se leen sus componentes en UTC) o 'YYYY-MM-DD'.
  fechaNacimiento?: Date | string | null;
}

export interface ResultadoCurp {
  ok: boolean;
  // Posiciones 1-4 (más 5-10 si se dio fecha de nacimiento).
  esperado: string;
  // Posiciones 1-4 esperadas.
  iniciales: string;
  // Posiciones 14-16 esperadas.
  consonantes: string;
  okIniciales: boolean;
  okConsonantes: boolean;
  diferencias: string[];
}

const PARTICULAS = new Set([
  'DA',
  'DAS',
  'DE',
  'DEL',
  'DER',
  'DI',
  'DIE',
  'DD',
  'EL',
  'LA',
  'LOS',
  'LAS',
  'LE',
  'LES',
  'MAC',
  'MC',
  'VAN',
  'VON',
  'Y',
]);

const NOMBRES_OMITIBLES = new Set(['JOSE', 'J', 'MARIA', 'MA', 'M']);

const ALTISONANTES = new Set(
  (
    'BACA BAKA BUEI BUEY CACA CACO CAGA CAGO CAKA CAKO COGE COGI COJA COJE COJI COJO ' +
    'COLA CULO FALO FETO GETA GUEI GUEY JETA JOTO KACA KACO KAGA KAGO KAKA KAKO KOGE ' +
    'KOGI KOJA KOJE KOJI KOJO KOLA KULO LILO LOCA LOCO LOKA LOKO MAME MAMO MEAR MEAS ' +
    'MEON MIAR MION MOCO MOKO MULA MULO NACA NACO PEDA PEDO PENE PIPI PITO POPO PUTA ' +
    'PUTO QULO RATA ROBA ROBE ROBO RUIN SENO TETA VACA VAGA VAGO VAKA VUEI VUEY WUEI WUEY'
  ).split(' '),
);

const VOCALES = 'AEIOU';

/** Mayúsculas, sin acentos, Ñ→X, sin puntos ni caracteres no letra. */
function normalizar(texto: string | null | undefined): string {
  return (texto ?? '')
    .toUpperCase()
    .replace(/Ñ/g, 'X')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[-_]/g, ' ')
    .replace(/[^A-Z ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Palabras del texto sin las partículas; si todas lo son, se usan todas. */
function palabrasUtiles(texto: string): string[] {
  const todas = texto ? texto.split(' ') : [];
  const utiles = todas.filter((p) => !PARTICULAS.has(p));
  return utiles.length > 0 ? utiles : todas;
}

function palabraNombre(nombre: string): string {
  const utiles = palabrasUtiles(nombre);
  if (utiles.length > 1 && NOMBRES_OMITIBLES.has(utiles[0])) return utiles[1];
  return utiles[0] ?? '';
}

function primeraVocalInterna(palabra: string): string {
  for (const c of palabra.slice(1)) if (VOCALES.includes(c)) return c;
  return 'X';
}

function primeraConsonanteInterna(palabra: string): string {
  for (const c of palabra.slice(1)) if (!VOCALES.includes(c)) return c;
  return 'X';
}

function fechaAAMMDD(f: Date | string): string | null {
  if (f instanceof Date) {
    if (isNaN(f.getTime())) return null;
    const a = String(f.getUTCFullYear() % 100).padStart(2, '0');
    const m = String(f.getUTCMonth() + 1).padStart(2, '0');
    const d = String(f.getUTCDate()).padStart(2, '0');
    return a + m + d;
  }
  const r = /^(\d{4})-(\d{2})-(\d{2})/.exec(f.trim());
  return r ? r[1].slice(2) + r[2] + r[3] : null;
}

export function validarCurpContraDatos(datos: DatosCurp): ResultadoCurp {
  const curp = (datos.curp ?? '').toUpperCase().replace(/\s+/g, '');
  const ap1 = palabrasUtiles(normalizar(datos.primerApellido))[0] ?? '';
  const ap2 = palabrasUtiles(normalizar(datos.segundoApellido))[0] ?? '';
  const nom = palabraNombre(normalizar(datos.nombre));

  let iniciales =
    (ap1[0] ?? 'X') +
    primeraVocalInterna(ap1) +
    (ap2[0] ?? 'X') +
    (nom[0] ?? 'X');
  if (ALTISONANTES.has(iniciales)) {
    iniciales = iniciales[0] + 'X' + iniciales.slice(2);
  }

  const consonantes =
    primeraConsonanteInterna(ap1) +
    primeraConsonanteInterna(ap2) +
    primeraConsonanteInterna(nom);

  const diferencias: string[] = [];
  let esperado = iniciales;

  if (curp.length !== 18) {
    diferencias.push(`La CURP tiene ${curp.length} caracteres y debe tener 18`);
  }

  const inicioReal = curp.slice(0, 4);
  const okIniciales = inicioReal === iniciales;
  if (!okIniciales) {
    diferencias.push(
      `La CURP empieza con ${inicioReal} pero por el nombre debería ser ${iniciales}`,
    );
  }

  const consReal = curp.slice(13, 16);
  const okConsonantes = consReal === consonantes;
  if (!okConsonantes && curp.length >= 16) {
    diferencias.push(
      `Las posiciones 14-16 de la CURP son ${consReal} pero por el nombre deberían ser ${consonantes}`,
    );
  }

  let okFecha = true;
  if (datos.fechaNacimiento) {
    const f = fechaAAMMDD(datos.fechaNacimiento);
    if (f) {
      esperado += f;
      const real = curp.slice(4, 10);
      if (real !== f) {
        okFecha = false;
        diferencias.push(
          `La fecha en la CURP es ${real} (AAMMDD) pero la fecha de nacimiento da ${f}`,
        );
      }
    }
  }

  return {
    ok: okIniciales && okConsonantes && okFecha && curp.length === 18,
    esperado,
    iniciales,
    consonantes,
    okIniciales,
    okConsonantes,
    diferencias,
  };
}
