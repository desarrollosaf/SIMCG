// Solo los módulos de ECharts que usan las gráficas de barras. Este archivo se
// carga con import() dinámico para que la librería quede en su propio chunk.
import { BarChart } from 'echarts/charts';
import {
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
} from 'echarts/components';
import * as echarts from 'echarts/core';
import { LegacyGridContainLabel } from 'echarts/features';
import { CanvasRenderer, SVGRenderer } from 'echarts/renderers';

echarts.use([
  BarChart,
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
  LegacyGridContainLabel,
  CanvasRenderer,
  SVGRenderer,
]);

export { echarts };
