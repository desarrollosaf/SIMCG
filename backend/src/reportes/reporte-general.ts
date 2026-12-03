import { respuestaExcel } from '../documentos/respuestas';
import { ReporteGeneralDto, TODAS_LAS_DEPENDENCIAS } from './dto/reportes.dto';
import { ReportesService } from './reportes.service';

/** Excel general: lo comparten /reportes/general/excel y /estadisticas/excel. */
export async function respuestaGeneralExcel(
  reportes: ReportesService,
  query: ReporteGeneralDto,
) {
  const buffer = await reportes.general({
    dependenciaId:
      query.dependencia === TODAS_LAS_DEPENDENCIAS
        ? null
        : Number(query.dependencia),
    fechaInicio: query.fecha_inicio,
    fechaFin: query.fecha_fin,
    tipoMovimientoId: query.tipo_movimiento_id,
    enviados: query.enviados === 1,
  });
  return respuestaExcel(buffer, 'general.xlsx');
}
