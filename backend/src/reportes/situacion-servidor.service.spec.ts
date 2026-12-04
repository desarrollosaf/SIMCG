import { NotFoundException } from '@nestjs/common';
import { getModelToken } from '@nestjs/sequelize';
import { Test } from '@nestjs/testing';
import { Declaracion } from '../database/models/declaracion.model';
import { ServidorPublico } from '../database/models/servidor-publico.model';
import { TipoMovimientoMcg } from '../database/models/tipo-movimiento-mcg.model';
import { PdfService } from '../documentos/pdf.service';
import { PlantillasService } from '../documentos/plantillas.service';
import { hoyMexico } from '../common/fechas';
import { envioTexto } from './general';
import { SituacionServidorService } from './situacion-servidor.service';
import {
  DeclaracionSituacion,
  ServidorSituacion,
  filasHtml,
  lineasAdscripcion,
  nombreCompletoMayusculas,
} from './situacion-servidor';

const servidor: ServidorSituacion = {
  nombre: 'María José',
  primerApellido: 'Núñez',
  segundoApellido: 'Peña',
  curp: 'NUPM800101MMCXXX01',
  dependencia: 'Secretaría de Asuntos Parlamentarios',
  direccion: 'Dirección de Apoyo Legislativo',
  departamento: 'Departamento de Enlace',
};

const decl = (c: Partial<DeclaracionSituacion> = {}): DeclaracionSituacion => ({
  tipoMovimiento: 'Modificación',
  fechaDeclaracion: '2026-03-01',
  obligado: true,
  causa: null,
  fechaEnvio: '2026-03-10',
  estatus: 'ENVIO EN TIEMPO',
  ...c,
});

// Texto plano del HTML: sin <style>, sin etiquetas, espacios normalizados.
const texto = (html: string): string =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

describe('situacion-servidor (funciones puras)', () => {
  it('nombre en mayúsculas con acentos y sin espacios dobles', () => {
    expect(nombreCompletoMayusculas(servidor)).toBe('MARÍA JOSÉ NÚÑEZ PEÑA');
    expect(
      nombreCompletoMayusculas({ ...servidor, segundoApellido: null }),
    ).toBe('MARÍA JOSÉ NÚÑEZ');
  });

  it('la adscripción omite lo que no hay (sin dirección ni departamento)', () => {
    expect(lineasAdscripcion(servidor)).toEqual([
      'SECRETARÍA DE ASUNTOS PARLAMENTARIOS',
      'DIRECCIÓN DE APOYO LEGISLATIVO',
      'DEPARTAMENTO DE ENLACE',
    ]);
    expect(
      lineasAdscripcion({ ...servidor, direccion: null, departamento: ' ' }),
    ).toEqual(['SECRETARÍA DE ASUNTOS PARLAMENTARIOS']);
  });

  it('ENVÍO: fecha o SIN ENVIO', () => {
    expect(envioTexto('2026-03-10')).toBe('ENVIADA EL: 2026-03-10');
    expect(envioTexto(null)).toBe('SIN ENVIO');
  });

  it('una fila por declaración con las siete celdas', () => {
    const html = filasHtml(servidor, [
      decl(),
      decl({ obligado: false, causa: 'Incapacidad', fechaEnvio: null }),
      decl({ obligado: false, causa: null, estatus: 'OMISO' }),
    ]);
    expect(html.match(/<tr>/g)).toHaveLength(3);
    expect(html.match(/<td>/g)).toHaveLength(21);
    const t = texto(html);
    expect(t).toContain('MARÍA JOSÉ NÚÑEZ PEÑA NUPM800101MMCXXX01');
    expect(t).toContain(
      'MODIFICACIÓN 2026-03-01 OBLIGADO ENVIADA EL: 2026-03-10',
    );
    expect(t).toContain('NO OBLIGADO - Incapacidad SIN ENVIO ENVIO EN TIEMPO');
    expect(t).toContain('NO OBLIGADO ENVIADA EL: 2026-03-10 OMISO');
  });

  it('escapa HTML en todos los campos', () => {
    const html = filasHtml({ ...servidor, nombre: '<b>x</b>', curp: '"&"' }, [
      decl({ causa: '<script>', obligado: false }),
    ]);
    expect(html).not.toContain('<b>');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;B&gt;X&lt;/B&gt;');
    expect(html).toContain('&quot;&amp;&quot;');
    expect(html).toContain('NO OBLIGADO - &lt;script&gt;');
  });

  it('sin declaraciones pone una fila de aviso', () => {
    expect(texto(filasHtml(servidor, []))).toContain(
      'SIN DECLARACIONES REGISTRADAS',
    );
  });
});

describe('SituacionServidorService', () => {
  let servicio: SituacionServidorService;
  const servidorModel = { findAll: jest.fn(), findByPk: jest.fn() };
  const tipoMovimientoModel = { findAll: jest.fn() };
  const declaracionModel = { findAll: jest.fn() };
  const pdf = { generar: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    const modulo = await Test.createTestingModule({
      providers: [
        SituacionServidorService,
        PlantillasService,
        { provide: PdfService, useValue: pdf },
        { provide: getModelToken(ServidorPublico), useValue: servidorModel },
        {
          provide: getModelToken(TipoMovimientoMcg),
          useValue: tipoMovimientoModel,
        },
        {
          provide: getModelToken(Declaracion, 'declaranet'),
          useValue: declaracionModel,
        },
      ],
    }).compile();
    servicio = modulo.get(SituacionServidorService);
    pdf.generar.mockResolvedValue(Buffer.from('%PDF'));
    tipoMovimientoModel.findAll.mockResolvedValue([
      { id: 1, valor: 'Ingreso' },
      { id: 3, valor: 'Modificación' },
    ]);
  });

  describe('servidores', () => {
    it('lista con dirección null cuando no hay (SIN REGISTRO)', async () => {
      servidorModel.findAll.mockResolvedValue([
        {
          id: '7',
          nombre: 'Ana',
          primerApellido: 'Ruiz',
          segundoApellido: null,
          curp: 'X',
          tipoDireccionId: 4,
          tipoDepartamentoId: 9,
          dependencia: { nombre: 'Dep' },
          direccion: { nombre: 'Dir' },
          departamento: { nombre: 'Depto' },
        },
        {
          id: 8,
          nombre: 'Beto',
          primerApellido: 'Paz',
          segundoApellido: 'Luna',
          curp: null,
          tipoDireccionId: null,
          tipoDepartamentoId: null,
          dependencia: null,
          direccion: null,
          departamento: null,
        },
      ]);
      expect(await servicio.servidores()).toEqual([
        {
          id: 7,
          nombre: 'Ana',
          primerApellido: 'Ruiz',
          segundoApellido: null,
          curp: 'X',
          dependencia: 'Dep',
          direccion: 'Dir',
          departamento: 'Depto',
        },
        {
          id: 8,
          nombre: 'Beto',
          primerApellido: 'Paz',
          segundoApellido: 'Luna',
          curp: null,
          dependencia: '',
          direccion: null,
          departamento: null,
        },
      ]);
    });
  });

  describe('generarPdf', () => {
    const servidorBd = {
      id: 7,
      nombre: 'Ana',
      primerApellido: 'Ruiz',
      segundoApellido: 'Gómez',
      curp: 'RUGA800101MMCXXX01',
      dependencia: { nombre: 'Dep' },
      direccion: null,
      departamento: null,
    };

    it('404 si el servidor no existe', async () => {
      servidorModel.findByPk.mockResolvedValue(null);
      await expect(servicio.generarPdf(99, 'x')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(pdf.generar).not.toHaveBeenCalled();
    });

    it('genera el PDF carta sin intereses y no falla sin dirección ni departamento', async () => {
      servidorModel.findByPk.mockResolvedValue(servidorBd);
      declaracionModel.findAll.mockResolvedValue([
        {
          tipoMovimientoId: 1,
          fechaDeclaracion: '2020-01-01',
          fechaEnvio: null,
          obligado: true,
          motivoNoObligadoId: null,
          motivoNoObligado: null,
        },
        {
          tipoMovimientoId: 3,
          fechaDeclaracion: hoyMexico(),
          fechaEnvio: hoyMexico(),
          obligado: false,
          motivoNoObligadoId: 2,
          motivoNoObligado: { causa: 'Incapacidad' },
        },
        {
          tipoMovimientoId: 77,
          fechaDeclaracion: hoyMexico(),
          fechaEnvio: null,
          obligado: false,
          motivoNoObligadoId: 9,
          motivoNoObligado: null,
        },
      ]);
      const r = await servicio.generarPdf(7, 'Oficio <1> & anexos\nlínea 2');
      expect(r.nombre).toBe('ServidorPublico.pdf');
      expect(r.buffer.toString()).toBe('%PDF');

      const consulta = (
        declaracionModel.findAll.mock.calls[0] as [
          { where: Record<string, unknown> },
        ]
      )[0];
      expect(consulta.where.servidorPublicoId).toBe(7);
      // tipo_movimiento != 5 (Op.ne es un símbolo).
      expect(
        Object.getOwnPropertySymbols(consulta.where.tipoMovimientoId),
      ).toHaveLength(1);

      const [html, opciones] = pdf.generar.mock.calls[0] as [
        string,
        { formato: string },
      ];
      expect(opciones.formato).toBe('letter');
      const t = texto(html);
      expect(t).toContain('CONSULTA INDIVIDUAL POR SERVIDOR PÚBLICO');
      expect(t).toContain(
        'NOMBRE DEPENDENCIA T. DE MOVIMIENTO F. DE MOVIMIENTO ESTADO ENVÍO ESTADO DEL SP',
      );
      expect(t).toContain(
        'ANA RUIZ GÓMEZ RUGA800101MMCXXX01 DEP INGRESO 2020-01-01 OBLIGADO SIN ENVIO OMISO',
      );
      expect(t).toContain('MODIFICACIÓN');
      expect(t).toContain('NO OBLIGADO - Incapacidad');
      expect(t).toContain('OBSERVACIONES: Oficio <1> & anexos línea 2');
      expect(html).toContain('Oficio &lt;1&gt; &amp; anexos\nlínea 2');
      expect(html).toContain('#d2d3d5');
    });
  });
});
