import { RegistroAuditoriaService } from '../auditoria/registro-auditoria.service';
import {
  ConflictException,
  Logger,
  PayloadTooLargeException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getModelToken } from '@nestjs/sequelize';
import { Test } from '@nestjs/testing';
import { Declaracion } from '../database/models/declaracion.model';
import { User } from '../database/models/user.model';
import { CorreoService, MensajeCorreo } from '../documentos/correo.service';
import { PlantillasService } from '../documentos/plantillas.service';
import {
  MAX_IMAGEN_BYTES,
  NotificacionesService,
} from './notificaciones.service';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);

const usuario = (id: number, email: string, nombre: string) => ({
  id,
  email,
  servidorPublicoId: id * 10,
  servidor: { nombre, primerApellido: 'Pérez', segundoApellido: 'Ñandú' },
});

describe('NotificacionesService', () => {
  const registroAuditoria = {
    registrar: jest.fn().mockResolvedValue(undefined),
  };
  const userModel = {
    findAll: jest.fn<Promise<unknown>, [{ include: { where: object }[] }]>(),
  };
  const declaracionModel = { findAll: jest.fn() };
  const correo = {
    enviar: jest.fn<Promise<unknown>, [MensajeCorreo]>(),
  };
  const config = { get: jest.fn() };
  let service: NotificacionesService;

  const dto = {
    dependencia: 3,
    encabezado: 'AVISO',
    mensaje: 'Línea 1\nLínea <2> & "3"',
  };

  const esperarFin = async (id: string) => {
    for (let i = 0; i < 100; i++) {
      if (service.estado(id).estado === 'terminado') return service.estado(id);
      await new Promise((r) => setTimeout(r, 5));
    }
    throw new Error('no terminó');
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    correo.enviar.mockResolvedValue({ simulado: false, capturado: false });
    config.get.mockImplementation((k: string) =>
      k === 'DECLARANET_LOGIN_URL'
        ? 'https://declaranet.test/login'
        : undefined,
    );
    const modulo = await Test.createTestingModule({
      providers: [
        NotificacionesService,
        PlantillasService,
        { provide: CorreoService, useValue: correo },
        { provide: ConfigService, useValue: config },
        { provide: RegistroAuditoriaService, useValue: registroAuditoria },
        { provide: getModelToken(User), useValue: userModel },
        {
          provide: getModelToken(Declaracion, 'declaranet'),
          useValue: declaracionModel,
        },
      ],
    }).compile();
    service = modulo.get(NotificacionesService);
  });

  it('cuenta destinatarios: omite conclusión, sin correo válido y repetidos; sin declaraciones sí cuenta', async () => {
    userModel.findAll.mockResolvedValue([
      usuario(1, 'a@x.com', 'Ana'),
      usuario(2, 'b@x.com', 'Beto'),
      usuario(3, 'sin-arroba', 'Carlos'),
      usuario(4, 'A@x.com', 'Repetido'),
      usuario(5, 'e@x.com', 'Sin declaraciones'),
    ]);
    // Ana: última = modificación (3) aunque antes hubo conclusión; Beto: última = conclusión.
    declaracionModel.findAll.mockResolvedValue([
      { servidorPublicoId: 10, tipoMovimientoId: 3 },
      { servidorPublicoId: 10, tipoMovimientoId: 4 },
      { servidorPublicoId: 20, tipoMovimientoId: 4 },
    ]);
    await expect(service.resumen({ dependencia: 3 })).resolves.toEqual({
      total: 2,
      omitidosConclusion: 1,
    });
  });

  it('un correo de prueba no recibe ni cuenta en los omitidos', async () => {
    userModel.findAll.mockResolvedValue([
      usuario(1, 'a@x.com', 'Ana'),
      usuario(2, 'b@example.com', 'Prueba concluida'),
    ]);
    // Ambos con última declaración = conclusión: el de prueba no suma a omitidos.
    declaracionModel.findAll.mockResolvedValue([
      { servidorPublicoId: 10, tipoMovimientoId: 3 },
      { servidorPublicoId: 20, tipoMovimientoId: 4 },
    ]);
    await expect(service.resumen({ dependencia: 3 })).resolves.toEqual({
      total: 1,
      omitidosConclusion: 0,
    });
  });

  it('filtra por dirección cuando se elige', async () => {
    userModel.findAll.mockResolvedValue([]);
    await service.resumen({ dependencia: 3, direccion: 9 });
    const include = userModel.findAll.mock.calls[0][0].include[0];
    expect(include.where).toEqual({ tipoDependenciaId: 3, tipoDireccionId: 9 });
  });

  it('envía un correo por destinatario con el asunto del encabezado y registra el resultado', async () => {
    userModel.findAll.mockResolvedValue([
      usuario(1, 'a@x.com', 'Ana'),
      usuario(2, 'b@x.com', 'Beto'),
    ]);
    declaracionModel.findAll.mockResolvedValue([]);
    const inicio = await service.enviar(dto, undefined, 7);
    expect(inicio.total).toBe(2);
    const fin = await esperarFin(inicio.id);
    expect(fin).toMatchObject({ enviados: 2, fallidos: 0 });
    expect(correo.enviar).toHaveBeenCalledTimes(2);
    const mensaje = correo.enviar.mock.calls[0][0];
    expect(mensaje.para).toBe('a@x.com');
    expect(mensaje.asunto).toBe('AVISO');
    expect(mensaje.adjuntos).toBeUndefined();
    const [entrada] = registroAuditoria.registrar.mock.calls[0] as [
      { evento: string; usuarioId: number; nuevos: Record<string, unknown> },
    ];
    expect(entrada).toMatchObject({
      evento: 'notification_sent',
      usuarioId: 7,
    });
    expect(entrada.nuevos).toMatchObject({
      encabezado: 'AVISO',
      total: 2,
      enviados: 2,
      fallidos: 0,
    });
  });

  it('cuenta fallidos sin tronar y guarda a quién no se pudo enviar', async () => {
    userModel.findAll.mockResolvedValue([
      usuario(1, 'a@x.com', 'Ana'),
      usuario(2, 'b@x.com', 'Beto'),
    ]);
    declaracionModel.findAll.mockResolvedValue([]);
    correo.enviar
      .mockResolvedValueOnce({ simulado: false })
      .mockRejectedValueOnce(new Error('smtp'));
    const fin = await esperarFin((await service.enviar(dto, undefined, 7)).id);
    expect(fin).toMatchObject({
      enviados: 1,
      fallidos: 1,
      errores: ['b@x.com'],
      motivo: 'smtp',
    });
  });

  it('un envío simulado no cuenta como enviado: es fallido y trae el motivo', async () => {
    userModel.findAll.mockResolvedValue([usuario(1, 'a@x.com', 'Ana')]);
    declaracionModel.findAll.mockResolvedValue([]);
    correo.enviar.mockResolvedValue({ simulado: true, capturado: true });
    const fin = await esperarFin((await service.enviar(dto, undefined, 7)).id);
    expect(fin).toMatchObject({
      enviados: 0,
      fallidos: 1,
      errores: ['a@x.com'],
    });
    expect(fin.motivo).toContain('No se pudo enviar el correo');
  });

  it('adjunta la imagen embebida (cid) cuando viene', async () => {
    userModel.findAll.mockResolvedValue([usuario(1, 'a@x.com', 'Ana')]);
    declaracionModel.findAll.mockResolvedValue([]);
    const id = (
      await service.enviar(
        dto,
        {
          buffer: PNG,
          originalname: 'a.png',
          mimetype: 'image/png',
          size: PNG.length,
        },
        7,
      )
    ).id;
    await esperarFin(id);
    const mensaje = correo.enviar.mock.calls[0][0];
    expect(mensaje.adjuntos?.[0]).toMatchObject({
      contentType: 'image/png',
      cid: 'imagen-notificacion',
    });
    expect(mensaje.html).toContain('cid:imagen-notificacion');
  });

  it('rechaza una imagen que no lo es aunque diga serlo, y una de más de 5 MB', async () => {
    const falsa = Buffer.from('<?php echo 1; ?>');
    await expect(
      service.enviar(
        dto,
        {
          buffer: falsa,
          originalname: 'a.png',
          mimetype: 'image/png',
          size: falsa.length,
        },
        7,
      ),
    ).rejects.toThrow(UnprocessableEntityException);
    const grande = Buffer.concat([PNG, Buffer.alloc(MAX_IMAGEN_BYTES)]);
    await expect(
      service.enviar(
        dto,
        {
          buffer: grande,
          originalname: 'a.png',
          mimetype: 'image/png',
          size: grande.length,
        },
        7,
      ),
    ).rejects.toThrow(PayloadTooLargeException);
    expect(correo.enviar).not.toHaveBeenCalled();
  });

  it('rechaza si no hay destinatarios', async () => {
    userModel.findAll.mockResolvedValue([]);
    await expect(service.enviar(dto, undefined, 7)).rejects.toThrow(
      UnprocessableEntityException,
    );
  });

  it('no deja iniciar un segundo envío mientras hay uno en curso', async () => {
    userModel.findAll.mockResolvedValue([usuario(1, 'a@x.com', 'Ana')]);
    declaracionModel.findAll.mockResolvedValue([]);
    let liberar!: () => void;
    correo.enviar.mockReturnValue(new Promise((r) => (liberar = () => r({}))));
    const primero = await service.enviar(dto, undefined, 7);
    await expect(service.enviar(dto, undefined, 7)).rejects.toThrow(
      ConflictException,
    );
    liberar();
    await esperarFin(primero.id);
    correo.enviar.mockResolvedValue({});
    await expect(service.enviar(dto, undefined, 7)).resolves.toBeDefined();
  });

  it('el correo lleva saludo, mensaje escapado con saltos, firma y botón; nombre con acentos', () => {
    const html = service.html('JOSÉ NÚÑEZ', dto, false);
    expect(html).toContain('C. JOSÉ NÚÑEZ');
    expect(html).toContain('P R E S E N T E');
    expect(html).toContain('Línea 1<br />Línea &lt;2&gt; &amp; &quot;3&quot;');
    expect(html).toContain('A t e n t a m e n t e');
    expect(html).toContain('Frinnet Argelia Delgado Pérez');
    expect(html).toContain('Directora de Registro Patrimonial');
    expect(html).toContain('href="https://declaranet.test/login"');
    expect(html).toContain('Empieza ahora');
    expect(html).not.toContain('cid:');
  });

  it('sin URL de login configurada el correo sale sin botón', () => {
    config.get.mockReturnValue(undefined);
    expect(service.html('ANA', dto, false)).not.toContain('Empieza ahora');
  });
});
