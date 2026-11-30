import { ColumnaExcel } from '../documentos/excel.service';
import { COLUMNAS_GENERAL } from '../reportes/general';

// Respaldo Excel de un libro (Actas/respaldo.blade.php del sistema viejo): las
// mismas columnas del reporte general, sin RFC, correo, teléfono ni tipo de declaración.
const ENCABEZADOS_SOPORTE = [
  'NOMBRE',
  'APELLIDO PATERNO',
  'APELLIDO MATERNO',
  'CURP',
  'CARGO',
  'DEPENDENCIA',
  'DIRECCION',
  'DEPARTAMENTO',
  'NIVEL CARGO',
  'T. DE MOVIMIENTO',
  'F. DE MOVIMIENTO',
  'ENVÍO',
  'ESTADO DEL SP',
  'ESTATUS',
];

export const COLUMNAS_SOPORTE: ColumnaExcel[] = ENCABEZADOS_SOPORTE.map(
  (encabezado) => {
    const columna = COLUMNAS_GENERAL.find((c) => c.encabezado === encabezado);
    if (!columna) throw new Error(`Columna desconocida: ${encabezado}`);
    return columna;
  },
);

/** Nombre del archivo de soporte de cada libro (SoporteInicial.xlsx, ...). */
export const NOMBRE_SOPORTE: Record<string, string> = {
  inicial: 'SoporteInicial.xlsx',
  modificacion: 'SoporteModificacion.xlsx',
  conclusion: 'SoporteConclusion.xlsx',
};
