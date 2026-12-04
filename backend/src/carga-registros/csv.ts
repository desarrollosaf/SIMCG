import { existeEnCalendario } from '../common/fechas';

export const MAX_BYTES_CSV = 5 * 1024 * 1024;
export const MAX_FILAS_CSV = 5000;

// Decodifica el archivo: UTF-8 (con o sin BOM) y, si no es UTF-8 válido,
// latin1 (Excel en español guarda los CSV en ANSI).
export function decodificar(buffer: Buffer): string {
  let datos = buffer;
  if (
    datos.length >= 3 &&
    datos[0] === 0xef &&
    datos[1] === 0xbb &&
    datos[2] === 0xbf
  ) {
    datos = datos.subarray(3);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(datos);
  } catch {
    return new TextDecoder('latin1').decode(datos);
  }
}

// Elige ',' o ';' según cuál aparece más en el primer renglón con contenido.
export function detectarDelimitador(texto: string): string {
  const linea = texto.split(/\r\n|\n|\r/).find((l) => l.trim() !== '') ?? '';
  const comas = (linea.match(/,/g) ?? []).length;
  const puntos = (linea.match(/;/g) ?? []).length;
  return puntos > comas ? ';' : ',';
}

interface Registro {
  renglon: number;
  campos: string[];
}

// Analizador CSV (RFC 4180): campos entre comillas con delimitadores, comillas
// dobles escapadas y saltos de línea; CRLF, LF o CR. Los renglones totalmente
// vacíos se descartan pero cuentan para la numeración.
export function analizarRegistros(texto: string, delim: string): Registro[] {
  const registros: Registro[] = [];
  let campos: string[] = [];
  let campo = '';
  let entreComillas = false;
  let linea = 1;
  let lineaInicio = 1;
  let huboComillas = false;

  const cerrarCampo = () => {
    campos.push(campo);
    campo = '';
    huboComillas = false;
  };
  const cerrarRegistro = () => {
    cerrarCampo();
    const vacio = campos.every((c) => c.trim() === '');
    if (!vacio) registros.push({ renglon: lineaInicio, campos });
    campos = [];
  };

  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (entreComillas) {
      if (c === '"') {
        if (texto[i + 1] === '"') {
          campo += '"';
          i++;
        } else {
          entreComillas = false;
        }
      } else {
        if (c === '\n') linea++;
        else if (c === '\r' && texto[i + 1] !== '\n') linea++;
        campo += c;
      }
      continue;
    }
    if (c === '"' && campo === '' && !huboComillas) {
      entreComillas = true;
      huboComillas = true;
    } else if (c === delim) {
      cerrarCampo();
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++;
      cerrarRegistro();
      linea++;
      lineaInicio = linea;
    } else {
      campo += c;
    }
  }
  if (campo !== '' || campos.length > 0 || huboComillas) cerrarRegistro();
  return registros;
}

// Acepta dd/mm/aaaa (sistema anterior) y aaaa-mm-dd; devuelve aaaa-mm-dd o
// null si no es una fecha real del calendario.
export function parsearFecha(valor: string): string | null {
  const texto = valor.trim();
  let anio: number, mes: number, dia: number;
  let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(texto);
  if (m) {
    dia = +m[1];
    mes = +m[2];
    anio = +m[3];
  } else {
    m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(texto);
    if (!m) return null;
    anio = +m[1];
    mes = +m[2];
    dia = +m[3];
  }
  if (!existeEnCalendario(anio, mes, dia)) return null;
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${anio}-${dos(mes)}-${dos(dia)}`;
}
