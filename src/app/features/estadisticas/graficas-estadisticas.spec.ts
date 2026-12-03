import { Estadisticas } from '../../core/services/estadisticas.service';
import { echarts } from '../../shared/grafica/echarts';
import { PALETA_CLARA } from '../../shared/grafica/paleta';
import {
  CATEGORIAS_MOVIMIENTOS,
  TITULO_OFICIOS,
  datosMovimientos,
  opcionesMovimientos,
  opcionesOficios,
  subtituloMovimientos,
  tablaMovimientos,
  tablaOficios,
} from './graficas-estadisticas';

const datos: Estadisticas = {
  fechaInicio: '2025-01-01',
  fechaFin: '2025-12-31',
  movimientos: [
    { tipoMovimientoId: 3, presentaron: 7, noPresentaron: 2, total: 9 },
    { tipoMovimientoId: 1, presentaron: 10, noPresentaron: 1, total: 11 },
    { tipoMovimientoId: 2, presentaron: 0, noPresentaron: 0, total: 0 },
    { tipoMovimientoId: 4, presentaron: 4, noPresentaron: 5, total: 9 },
  ],
  totalObligados: 29,
  noObligados: { presentaron: 1, noPresentaron: 3, total: 4 },
  oficios: { preventivo: 6, omiso: 32 },
};

describe('graficas-estadisticas', () => {
  it('las categorías son las del sistema viejo', () => {
    expect(CATEGORIAS_MOVIMIENTOS).toEqual([
      'INICIAL',
      'INICIAL (REINGRESO)',
      'MODIFICACIÓN',
      'CONCLUSIÓN',
      'NO OBLIGADOS',
    ]);
  });

  it('subtítulo con los totales de obligados y no obligados', () => {
    expect(subtituloMovimientos(datos)).toBe(
      'Servidores públicos obligados: 29, servidores públicos no obligados: 4',
    );
  });

  it('ordena por id, agrega no obligados y oculta categorías sin datos', () => {
    expect(datosMovimientos(datos)).toEqual({
      categorias: ['INICIAL', 'MODIFICACIÓN', 'CONCLUSIÓN', 'NO OBLIGADOS'],
      presentaron: [10, 7, 4, 1],
      noPresentaron: [1, 2, 5, 3],
    });
  });

  it('tabla para CSV/XLS: una fila por categoría', () => {
    const tabla = tablaMovimientos(datos);
    expect(tabla.encabezados).toEqual(['Tipo de movimiento', 'Presentaron', 'No presentaron']);
    expect(tabla.filas).toHaveLength(4);
    expect(tabla.filas[1]).toEqual(['MODIFICACIÓN', 7, 2]);
    expect(tabla.filas[3]).toEqual(['NO OBLIGADOS', 1, 3]);
    expect(tablaOficios(datos)).toEqual({
      encabezados: ['Oficios', 'Preventivo', 'Omiso'],
      filas: [['Oficios', 6, 32]],
    });
  });

  it('la gráfica de servidores públicos son barras verticales con dos series y etiquetas', () => {
    const o = opcionesMovimientos(datos)(PALETA_CLARA, false) as any;
    expect(o.xAxis.type).toBe('category');
    expect(o.xAxis.data).toEqual(['INICIAL', 'MODIFICACIÓN', 'CONCLUSIÓN', 'NO OBLIGADOS']);
    expect(o.yAxis.name).toBe('Servidores públicos');
    expect(o.series.map((s: any) => s.name)).toEqual(['Presentaron', 'No presentaron']);
    expect(o.series.every((s: any) => s.type === 'bar' && s.label.show)).toBe(true);
    expect(o.series[0].data).toEqual([10, 7, 4, 1]);
  });

  it('la gráfica de oficios tiene Preventivo y Omiso y el eje dice Oficios', () => {
    const o = opcionesOficios(datos)(PALETA_CLARA, false) as any;
    expect(o.xAxis.data).toEqual(['Oficios']);
    expect(o.yAxis.name).toBe('Oficios');
    expect(o.series.map((s: any) => [s.name, s.data])).toEqual([
      ['Preventivo', [6]],
      ['Omiso', [32]],
    ]);
    expect(TITULO_OFICIOS).not.toMatch(/extempor/i);
  });

  it('el título va dentro de la imagen solo al exportar', () => {
    const pantalla = opcionesOficios(datos)(PALETA_CLARA, false) as any;
    const imagen = opcionesOficios(datos)(PALETA_CLARA, true) as any;
    expect(pantalla.title.show).toBe(false);
    expect(imagen.title.show).toBe(true);
    expect(imagen.title.text).toBe(TITULO_OFICIOS);
    expect(imagen.title.subtext).toBe('Oficios generados en el periodo');
  });

  it('ECharts dibuja el SVG de exportación con título, series y etiquetas', () => {
    const instancia = echarts.init(null, null, {
      renderer: 'svg',
      ssr: true,
      width: 900,
      height: 400,
    });
    instancia.setOption({
      ...opcionesMovimientos(datos)(PALETA_CLARA, true),
      animation: false,
    });
    const svg = instancia.renderToSVGString();
    instancia.dispose();
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('Gráfica de servidores públicos por tipo de movimiento');
    expect(svg).toContain('MODIFICACIÓN');
    expect(svg).toContain('No presentaron');
    expect(svg).toContain('MODIFICACIÓN');
  });
});
