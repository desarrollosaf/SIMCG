import { BadRequestException } from '@nestjs/common';
import * as XLSX from 'xlsx-js-style';
import type { ArchivoSubido } from '../common/archivo-subido';
import {
  MAX_BYTES_CSV,
  MAX_FILAS_CSV,
  analizarRegistros,
  decodificar,
  detectarDelimitador,
  parsearFecha,
} from './csv';

export interface FilaTabla {
  // Número de renglón en el archivo (el encabezado suele ser el 1).
  renglon: number;
  celdas: string[];
}

export interface Tabla {
  formato: 'csv' | 'xlsx';
  encabezados: string[];
  filas: FilaTabla[];
}

// Lo mínimo que se necesita del archivo subido.
type Archivo = Pick<ArchivoSubido, 'buffer' | 'originalname'>;

const MENSAJE_ARCHIVO_VACIO = 'El archivo está vacío';

const aTexto = (valor: unknown): string => {
  if (valor === null || valor === undefined) return '';
  if (typeof valor === 'number') {
    return Number.isFinite(valor) ? String(valor) : '';
  }
  if (valor instanceof Date) return valor.toISOString().slice(0, 10);
  if (typeof valor === 'boolean') return valor ? 'SI' : 'NO';
  return typeof valor === 'string' ? valor.trim() : '';
};

function tablaDeRegistros(
  registros: { renglon: number; celdas: string[] }[],
  formato: Tabla['formato'],
): Tabla {
  if (registros.length === 0) {
    throw new BadRequestException(MENSAJE_ARCHIVO_VACIO);
  }
  const [encabezado, ...datos] = registros;
  if (datos.length === 0) {
    throw new BadRequestException('El archivo no tiene renglones de datos');
  }
  if (datos.length > MAX_FILAS_CSV) {
    throw new BadRequestException(
      `El archivo excede el máximo de ${MAX_FILAS_CSV} renglones`,
    );
  }
  return {
    formato,
    encabezados: encabezado.celdas.map((c) => c.trim()),
    filas: datos,
  };
}

function leerExcel(buffer: Buffer): Tabla {
  let libro: XLSX.WorkBook;
  try {
    libro = XLSX.read(buffer, { type: 'buffer' });
  } catch {
    throw new BadRequestException(
      'No se pudo leer el archivo de Excel. Verifica que no esté dañado',
    );
  }
  const hoja = libro.Sheets[libro.SheetNames[0]];
  if (!hoja || !hoja['!ref']) {
    throw new BadRequestException(MENSAJE_ARCHIVO_VACIO);
  }
  const primerRenglon = XLSX.utils.decode_range(hoja['!ref']).s.r;
  const matriz = XLSX.utils.sheet_to_json<unknown[]>(hoja, {
    header: 1,
    raw: true,
    defval: '',
    blankrows: true,
  });
  const registros = matriz
    .map((fila, i) => ({
      renglon: primerRenglon + i + 1,
      celdas: fila.map(aTexto),
    }))
    .filter((r) => r.celdas.some((c) => c !== ''));
  return tablaDeRegistros(registros, 'xlsx');
}

function leerTextoCsv(buffer: Buffer): Tabla {
  const texto = decodificar(buffer);
  const registros = analizarRegistros(texto, detectarDelimitador(texto)).map(
    (r) => ({ renglon: r.renglon, celdas: r.campos.map((c) => c.trim()) }),
  );
  return tablaDeRegistros(registros, 'csv');
}

// Lee un .xlsx/.xls (primera hoja) o un .csv como una tabla de textos. Lanza 400
// con mensajes en español.
export function leerTabla(archivo: Archivo | undefined): Tabla {
  if (!archivo || !archivo.buffer) {
    throw new BadRequestException('Adjunta un archivo de Excel o CSV');
  }
  const nombre = archivo.originalname ?? '';
  const esCsv = /\.csv$/i.test(nombre);
  const esExcel = /\.xlsx?$/i.test(nombre);
  if (!esCsv && !esExcel) {
    throw new BadRequestException(
      'El archivo debe ser de Excel (.xlsx, .xls) o CSV (.csv)',
    );
  }
  if (archivo.buffer.length === 0) {
    throw new BadRequestException(MENSAJE_ARCHIVO_VACIO);
  }
  if (archivo.buffer.length > MAX_BYTES_CSV) {
    throw new BadRequestException('El archivo excede el tamaño máximo de 5 MB');
  }
  return esExcel ? leerExcel(archivo.buffer) : leerTextoCsv(archivo.buffer);
}

// Fecha como la capturan en Excel: número de serie (días desde 1899-12-30).
export function fechaDeSerial(valor: string): string | null {
  if (!/^\d{1,6}(\.\d+)?$/.test(valor)) return null;
  const dias = Math.floor(Number(valor));
  // Del 18/05/1927 (10000; evita confundir un año como 2025) al 31/12/2199.
  if (dias < 10000 || dias > 109572) return null;
  const fecha = new Date(Date.UTC(1899, 11, 30) + dias * 86400000);
  return fecha.toISOString().slice(0, 10);
}

// dd/mm/aaaa, aaaa-mm-dd o número de serie de Excel; devuelve aaaa-mm-dd o null.
export function parsearFechaFlexible(valor: string): string | null {
  return parsearFecha(valor) ?? fechaDeSerial(valor.trim());
}
