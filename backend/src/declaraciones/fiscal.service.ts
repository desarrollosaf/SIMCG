import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op } from 'sequelize';
import {
  Aclaracion,
  TIPO_ACLARACION_DOCUMENTO_SAT,
} from '../database/models/aclaracion.model';
import { Declaracion } from '../database/models/declaracion.model';
import { DocumentoSat } from '../database/models/documento-sat.model';
import { TIPO_MOV_INTERESES } from '../database/models/tipo-movimiento-mcg.model';
import { hoyMexico } from '../servidores/movimientos.reglas';
import { DeclaranetService } from './declaranet.service';
import { estatusGeneral } from '../reportes/plazos';
import { FilaReporte, ReportesService } from '../reportes/reportes.service';

/**
 * Fila del reporte fiscal: la de cualquier reporte de declaraciones más el
 * id del documento que se abre en Declaranet (documento_sats.id en el fiscal;
 * aclaraciones.id en las aclaraciones).
 */
export interface FilaFiscal extends FilaReporte {
  documentoId: number | null;
}

type Fuente = 'fiscal' | 'aclaraciones';

/**
 * Reporte de comprobante fiscal (PDFController::buildDeclFiscal y
 * ReporteFiscalAclaracion): declaraciones obligadas, sin intereses, con
 * documento del SAT pendiente de evidencia o con aclaración del documento.
 */
@Injectable()
export class FiscalService {
  constructor(
    @InjectModel(DocumentoSat, 'declaranet')
    private readonly documentoModel: typeof DocumentoSat,
    @InjectModel(Aclaracion, 'declaranet')
    private readonly aclaracionModel: typeof Aclaracion,
    @InjectModel(Declaracion, 'declaranet')
    private readonly declaracionModel: typeof Declaracion,
    private readonly reportes: ReportesService,
    private readonly declaranet: DeclaranetService,
  ) {}

  /** Declaraciones con documento SAT que requiere evidencia. */
  fiscal(): Promise<FilaFiscal[]> {
    return this.filas('fiscal');
  }

  /** Declaraciones con aclaración del documento SAT. */
  aclaraciones(): Promise<FilaFiscal[]> {
    return this.filas('aclaraciones');
  }

  excelFiscal(): Promise<Buffer> {
    return this.excel('fiscal');
  }

  excelAclaraciones(): Promise<Buffer> {
    return this.excel('aclaraciones');
  }

  /** PDF del documento SAT, solo si pertenece a una fila del reporte fiscal. */
  async pdfFiscal(documentoSatId: number): Promise<Buffer> {
    const doc = await this.documentoModel.findOne({
      attributes: ['id', 'declaracionId'],
      where: { id: documentoSatId, requiereCargarEvidencia: true },
    });
    if (!doc || !(await this.declaracionDelReporte(doc.declaracionId))) {
      throw new NotFoundException('El documento no está en el reporte fiscal.');
    }
    return this.declaranet.documentoFiscal(Number(doc.id));
  }

  /** PDF de la aclaración, solo si pertenece a una fila del reporte de aclaraciones. */
  async pdfAclaracion(aclaracionId: number): Promise<Buffer> {
    const aclaracion = await this.aclaracionModel.findOne({
      attributes: ['id', 'aclaracionableId'],
      where: {
        id: aclaracionId,
        aclaracionableType: TIPO_ACLARACION_DOCUMENTO_SAT,
      },
    });
    const doc = aclaracion
      ? await this.documentoModel.findByPk(aclaracion.aclaracionableId, {
          attributes: ['id', 'declaracionId'],
        })
      : null;
    if (!doc || !(await this.declaracionDelReporte(doc.declaracionId))) {
      throw new NotFoundException(
        'La aclaración no está en el reporte de aclaraciones.',
      );
    }
    return this.declaranet.documentoAclaracion(Number(aclaracionId));
  }

  /** Declaración -> id del documento (o de la aclaración) que se muestra en la fila. */
  private async documentosPorDeclaracion(
    fuente: Fuente,
  ): Promise<Map<number, number>> {
    const porDeclaracion = new Map<number, number>();
    if (fuente === 'fiscal') {
      const docs = await this.documentoModel.findAll({
        attributes: ['id', 'declaracionId'],
        where: { requiereCargarEvidencia: true },
        order: [['id', 'ASC']],
      });
      // Si una declaración tiene varios documentos se muestra el primero.
      for (const d of docs) {
        const declaracion = Number(d.declaracionId);
        if (!porDeclaracion.has(declaracion)) {
          porDeclaracion.set(declaracion, Number(d.id));
        }
      }
      return porDeclaracion;
    }

    const aclaraciones = await this.aclaracionModel.findAll({
      attributes: ['id', 'aclaracionableId'],
      where: { aclaracionableType: TIPO_ACLARACION_DOCUMENTO_SAT },
      order: [['id', 'ASC']],
    });
    if (aclaraciones.length === 0) return porDeclaracion;
    const docs = await this.documentoModel.findAll({
      attributes: ['id', 'declaracionId'],
      where: { id: aclaraciones.map((a) => Number(a.aclaracionableId)) },
    });
    const declaracionDeDoc = new Map(
      docs.map((d) => [Number(d.id), Number(d.declaracionId)]),
    );
    for (const a of aclaraciones) {
      const declaracion = declaracionDeDoc.get(Number(a.aclaracionableId));
      if (declaracion !== undefined && !porDeclaracion.has(declaracion)) {
        porDeclaracion.set(declaracion, Number(a.id));
      }
    }
    return porDeclaracion;
  }

  private async declaracionesDelReporte(ids: number[]): Promise<Declaracion[]> {
    if (ids.length === 0) return [];
    return this.declaracionModel.findAll({
      attributes: [
        'id',
        'servidorPublicoId',
        'tipoMovimientoId',
        'fechaDeclaracion',
        'fechaEnvio',
      ],
      where: {
        id: ids,
        obligado: { [Op.ne]: false },
        tipoMovimientoId: { [Op.ne]: TIPO_MOV_INTERESES },
      },
      order: [['id', 'ASC']],
    });
  }

  private async declaracionDelReporte(declaracionId: number): Promise<boolean> {
    const declaraciones = await this.declaracionesDelReporte([
      Number(declaracionId),
    ]);
    return declaraciones.length > 0;
  }

  private async filas(fuente: Fuente): Promise<FilaFiscal[]> {
    const documentos = await this.documentosPorDeclaracion(fuente);
    const declaraciones = await this.declaracionesDelReporte([
      ...documentos.keys(),
    ]);
    const hoy = hoyMexico();
    const filas = await this.reportes.filas(declaraciones, (d) =>
      estatusGeneral({
        tipoMovimientoId: Number(d.tipoMovimientoId),
        fechaDeclaracion: d.fechaDeclaracion,
        fechaEnvio: d.fechaEnvio,
        hoy,
      }),
    );
    return filas.map((f) => ({
      ...f,
      documentoId: documentos.get(f.id) ?? null,
    }));
  }

  private async excel(fuente: Fuente): Promise<Buffer> {
    const documentos = await this.documentosPorDeclaracion(fuente);
    const ids = [...documentos.keys()];
    return this.reportes.excelDeclaraciones(
      fuente === 'fiscal' ? 'Fiscal' : 'Fiscal aclaraciones',
      null,
      {
        id: ids.length > 0 ? ids : [0],
        obligado: { [Op.ne]: false },
        tipoMovimientoId: { [Op.ne]: TIPO_MOV_INTERESES },
      },
    );
  }
}
