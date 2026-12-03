/** Tabla de datos de una gráfica (la que se exporta a CSV y XLS). */
export interface TablaDatos {
  encabezados: string[];
  filas: (string | number)[][];
}

const BOM = '﻿';

/** Antepone un apóstrofo a los textos que Excel interpretaría como fórmula (= + - @ tabulador o retorno). */
function neutralizarFormula(valor: string | number): string {
  const texto = String(valor);
  return typeof valor === 'string' && /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
}

function celdaCsv(valor: string | number): string {
  const texto = neutralizarFormula(valor);
  return /[",\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/** CSV con BOM UTF-8 para que Excel muestre bien los acentos. */
export function csvDeTabla(tabla: TablaDatos): string {
  const lineas = [tabla.encabezados, ...tabla.filas].map((fila) => fila.map(celdaCsv).join(','));
  return BOM + lineas.join('\r\n') + '\r\n';
}

function escaparHtml(valor: string | number): string {
  return String(valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Tabla HTML con extensión .xls (Excel la abre como hoja de cálculo), UTF-8. */
export function xlsDeTabla(tabla: TablaDatos, hoja: string): string {
  const encabezado = tabla.encabezados
    .map((e) => `<th>${escaparHtml(neutralizarFormula(e))}</th>`)
    .join('');
  const cuerpo = tabla.filas
    .map(
      (fila) =>
        `<tr>${fila.map((c) => `<td>${escaparHtml(neutralizarFormula(c))}</td>`).join('')}</tr>`,
    )
    .join('');
  return (
    '<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8">' +
    `<!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>${escaparHtml(hoja)}</x:Name>` +
    '<x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->' +
    `</head><body><table><thead><tr>${encabezado}</tr></thead><tbody>${cuerpo}</tbody></table></body></html>`
  );
}
