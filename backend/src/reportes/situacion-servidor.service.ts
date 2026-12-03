import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op } from 'sequelize';
import { Declaracion } from '../database/models/declaracion.model';
import { MotivoNoObligado } from '../database/models/motivo-no-obligado.model';
import { ServidorPublico } from '../database/models/servidor-publico.model';
import { TipoDepartamento } from '../database/models/tipo-departamento.model';
import { TipoDependencia } from '../database/models/tipo-dependencia.model';
import { TipoDireccion } from '../database/models/tipo-direccion.model';
import {
  TIPO_MOV_INTERESES,
  TipoMovimientoMcg,
} from '../database/models/tipo-movimiento-mcg.model';
import { PdfService } from '../documentos/pdf.service';
import { PlantillasService } from '../documentos/plantillas.service';
import { hoyMexico } from '../servidores/movimientos.reglas';
import { PdfGenerado } from './oficios.service';
import { estatusGeneral } from './plazos';
import {
  DeclaracionSituacion,
  NOMBRE_PDF_SITUACION,
  ServidorLista,
  ServidorSituacion,
  filasHtml,
} from './situacion-servidor';

const MARGENES_CARTA = {
  top: '3cm',
  right: '2cm',
  bottom: '2cm',
  left: '2cm',
};

@Injectable()
export class SituacionServidorService {
  constructor(
    @InjectModel(ServidorPublico)
    private readonly servidorModel: typeof ServidorPublico,
    @InjectModel(TipoMovimientoMcg)
    private readonly tipoMovimientoModel: typeof TipoMovimientoMcg,
    @InjectModel(Declaracion, 'declaranet')
    private readonly declaracionModel: typeof Declaracion,
    private readonly pdf: PdfService,
    private readonly plantillas: PlantillasService,
  ) {}

  /** Servidores vigentes (sin bajas) para elegir a quién generar el PDF (SelectSPData). */
  async servidores(): Promise<ServidorLista[]> {
    const servidores = await this.servidorModel.findAll({
      attributes: [
        'id',
        'nombre',
        'primerApellido',
        'segundoApellido',
        'curp',
        'tipoDireccionId',
        'tipoDepartamentoId',
      ],
      include: [
        { model: TipoDependencia, attributes: ['id', 'nombre'] },
        { model: TipoDireccion, attributes: ['id', 'nombre'] },
        { model: TipoDepartamento, attributes: ['id', 'nombre'] },
      ],
      order: [['id', 'ASC']],
    });
    return servidores.map((s) => ({
      id: Number(s.id),
      nombre: s.nombre,
      primerApellido: s.primerApellido,
      segundoApellido: s.segundoApellido,
      curp: s.curp,
      dependencia: s.dependencia?.nombre ?? '',
      direccion:
        s.tipoDireccionId != null ? (s.direccion?.nombre ?? null) : null,
      departamento:
        s.tipoDepartamentoId != null ? (s.departamento?.nombre ?? null) : null,
    }));
  }

  /** PDF con todas las declaraciones del servidor (sin intereses) y las observaciones. */
  async generarPdf(
    servidorId: number,
    observaciones: string,
  ): Promise<PdfGenerado> {
    const servidor = await this.servidorModel.findByPk(servidorId, {
      include: [TipoDependencia, TipoDireccion, TipoDepartamento],
    });
    if (!servidor) {
      throw new NotFoundException('El servidor público no existe.');
    }
    const [declaraciones, tipos] = await Promise.all([
      this.declaracionModel.findAll({
        where: {
          servidorPublicoId: servidor.id,
          tipoMovimientoId: { [Op.ne]: TIPO_MOV_INTERESES },
        },
        include: [MotivoNoObligado],
        order: [['id', 'ASC']],
      }),
      this.tipoMovimientoModel.findAll({ paranoid: false }),
    ]);
    const valorTipo = new Map(tipos.map((t) => [Number(t.id), t.valor]));
    const hoy = hoyMexico();

    const filas: DeclaracionSituacion[] = declaraciones.map((d) => {
      const tipoMovimientoId = Number(d.tipoMovimientoId);
      return {
        tipoMovimiento: valorTipo.get(tipoMovimientoId) ?? '',
        fechaDeclaracion: d.fechaDeclaracion,
        obligado: !!d.obligado,
        causa: d.motivoNoObligadoId
          ? (d.motivoNoObligado?.causa ?? null)
          : null,
        fechaEnvio: d.fechaEnvio,
        estatus: estatusGeneral({
          tipoMovimientoId,
          fechaDeclaracion: d.fechaDeclaracion,
          fechaEnvio: d.fechaEnvio,
          hoy,
        }),
      };
    });

    const html = this.html(
      {
        nombre: servidor.nombre,
        primerApellido: servidor.primerApellido,
        segundoApellido: servidor.segundoApellido,
        curp: servidor.curp,
        dependencia: servidor.dependencia?.nombre ?? null,
        direccion: servidor.direccion?.nombre ?? null,
        departamento: servidor.departamento?.nombre ?? null,
      },
      filas,
      observaciones,
    );
    const buffer = await this.pdf.generar(html, {
      formato: 'letter',
      margenes: MARGENES_CARTA,
    });
    return { buffer, nombre: NOMBRE_PDF_SITUACION };
  }

  /** HTML del PDF (público para probarlo sin Chromium). */
  html(
    servidor: ServidorSituacion,
    declaraciones: DeclaracionSituacion[],
    observaciones: string,
  ): string {
    return this.plantillas.renderizar('situacion-servidor', {
      filas: filasHtml(servidor, declaraciones),
      observaciones,
    });
  }
}
