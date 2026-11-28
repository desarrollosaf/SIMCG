import { Estadisticas } from '../../core/services/reportes.service';
import { ConstructorOpciones } from '../../shared/grafica/grafica';
import { Paleta } from '../../shared/grafica/paleta';
import { TablaDatos } from '../../shared/utils/exportar-tabla';

export const TITULO_MOVIMIENTOS = 'Gráfica de servidores públicos por tipo de movimiento';
// En el sistema viejo decía «y extemporáneos», pero nunca hubo esa serie.
export const TITULO_OFICIOS = 'Gráfica de oficios preventivos y por omisión';
export const SUBTITULO_OFICIOS = 'Oficios generados en el periodo';

/** Categorías de la gráfica de servidores: los 4 movimientos (ids 1 a 4) y los no obligados. */
export const CATEGORIAS_MOVIMIENTOS = [
  'INICIAL',
  'INICIAL (REINGRESO)',
  'MODIFICACIÓN',
  'CONCLUSIÓN',
  'NO OBLIGADOS',
];

export const SERIES_MOVIMIENTOS = ['Presentaron', 'No presentaron'];
export const SERIES_OFICIOS = ['Preventivo', 'Omiso'];

export function subtituloMovimientos(d: Estadisticas): string {
  return (
    `Servidores públicos obligados: ${d.totalObligados}, ` +
    `servidores públicos no obligados: ${d.noObligados.total}`
  );
}

/**
 * Presentaron y no presentaron por categoría, en el orden de CATEGORIAS_MOVIMIENTOS.
 * Las categorías sin datos en el periodo (p. ej. INICIAL (REINGRESO), que ya no se usa)
 * no se muestran; si ninguna tiene datos se dejan todas en cero.
 */
export function datosMovimientos(d: Estadisticas): {
  categorias: string[];
  presentaron: number[];
  noPresentaron: number[];
} {
  const filas = [...d.movimientos].sort((a, b) => a.tipoMovimientoId - b.tipoMovimientoId);
  const presentaron = [...filas.map((m) => m.presentaron), d.noObligados.presentaron];
  const noPresentaron = [...filas.map((m) => m.noPresentaron), d.noObligados.noPresentaron];
  const indices = CATEGORIAS_MOVIMIENTOS.map((_, i) => i).filter(
    (i) => (presentaron[i] ?? 0) + (noPresentaron[i] ?? 0) > 0,
  );
  const usar = indices.length > 0 ? indices : CATEGORIAS_MOVIMIENTOS.map((_, i) => i);
  return {
    categorias: usar.map((i) => CATEGORIAS_MOVIMIENTOS[i]),
    presentaron: usar.map((i) => presentaron[i] ?? 0),
    noPresentaron: usar.map((i) => noPresentaron[i] ?? 0),
  };
}

export function tablaMovimientos(d: Estadisticas): TablaDatos {
  const { categorias, presentaron, noPresentaron } = datosMovimientos(d);
  return {
    encabezados: ['Tipo de movimiento', ...SERIES_MOVIMIENTOS],
    filas: categorias.map((categoria, i) => [categoria, presentaron[i], noPresentaron[i]]),
  };
}

export function tablaOficios(d: Estadisticas): TablaDatos {
  return {
    encabezados: ['Oficios', ...SERIES_OFICIOS],
    filas: [['Oficios', d.oficios.preventivo, d.oficios.omiso]],
  };
}

interface DefinicionBarras {
  titulo: string;
  subtitulo: string;
  categorias: string[];
  series: { nombre: string; datos: number[] }[];
  ejeValores: string;
}

/**
 * Barras horizontales agrupadas, como las de Highcharts del sistema viejo.
 * En pantalla el título va en el HTML de la tarjeta; al exportar entra en la imagen.
 */
function barrasHorizontales(def: DefinicionBarras, paleta: Paleta, exportando: boolean) {
  return {
    backgroundColor: paleta.fondo,
    textStyle: { color: paleta.texto },
    title: {
      show: exportando,
      text: def.titulo,
      subtext: def.subtitulo,
      left: 'center',
      textStyle: { color: paleta.texto, fontSize: 16, fontWeight: 700 },
      subtextStyle: { color: paleta.suave, fontSize: 12 },
    },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    legend: {
      bottom: 0,
      textStyle: { color: paleta.texto },
      itemWidth: 14,
      itemHeight: 10,
    },
    grid: {
      top: exportando ? 70 : 16,
      left: 16,
      right: 48,
      bottom: 64,
      containLabel: true,
    },
    xAxis: {
      type: 'value',
      min: 0,
      minInterval: 1,
      name: def.ejeValores,
      nameLocation: 'middle',
      nameGap: 30,
      nameTextStyle: { color: paleta.suave },
      axisLabel: { color: paleta.suave },
      splitLine: { lineStyle: { color: paleta.borde } },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: def.categorias,
      axisLabel: { color: paleta.texto },
      axisLine: { lineStyle: { color: paleta.borde } },
      axisTick: { show: false },
    },
    series: def.series.map((serie, i) => ({
      name: serie.nombre,
      type: 'bar',
      data: serie.datos,
      itemStyle: { color: paleta.series[i], borderRadius: [0, 4, 4, 0] },
      label: { show: true, position: 'right', color: paleta.texto },
    })),
  };
}

export function opcionesMovimientos(d: Estadisticas): ConstructorOpciones {
  const { categorias, presentaron, noPresentaron } = datosMovimientos(d);
  return (paleta, exportando) =>
    barrasHorizontales(
      {
        titulo: TITULO_MOVIMIENTOS,
        subtitulo: subtituloMovimientos(d),
        categorias,
        series: [
          { nombre: SERIES_MOVIMIENTOS[0], datos: presentaron },
          { nombre: SERIES_MOVIMIENTOS[1], datos: noPresentaron },
        ],
        ejeValores: 'Servidores públicos',
      },
      paleta,
      exportando,
    );
}

export function opcionesOficios(d: Estadisticas): ConstructorOpciones {
  return (paleta, exportando) =>
    barrasHorizontales(
      {
        titulo: TITULO_OFICIOS,
        subtitulo: SUBTITULO_OFICIOS,
        categorias: ['Oficios'],
        series: [
          { nombre: SERIES_OFICIOS[0], datos: [d.oficios.preventivo] },
          { nombre: SERIES_OFICIOS[1], datos: [d.oficios.omiso] },
        ],
        // El viejo decía «Servidores Públicos» por copiar la gráfica anterior.
        ejeValores: 'Oficios',
      },
      paleta,
      exportando,
    );
}
