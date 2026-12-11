import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { CorreoService } from './correo.service';

jest.mock('nodemailer');

const configCon = (valores: Record<string, string>) =>
  ({ get: (clave: string) => valores[clave] }) as unknown as ConfigService;

describe('CorreoService', () => {
  const sendMail = jest.fn();

  beforeEach(() => {
    jest.resetAllMocks();
    sendMail.mockResolvedValue({
      messageId: 'abc',
      accepted: ['a@b.mx'],
      rejected: [],
    });
    (nodemailer.createTransport as jest.Mock).mockReturnValue({ sendMail });
  });

  it('sin MAIL_HOST lanza error claro', async () => {
    const servicio = new CorreoService(
      configCon({ ENVIOS_HABILITADOS: 'true' }),
    );
    const mensaje = { para: 'a@b.mx', asunto: 'x', html: '<p>x</p>' };
    await expect(servicio.enviar(mensaje)).rejects.toThrow(
      ServiceUnavailableException,
    );
    await expect(servicio.enviar(mensaje)).rejects.toThrow(
      'No se pudo enviar el correo: el correo no está configurado',
    );
    expect(nodemailer.createTransport).not.toHaveBeenCalled();
  });

  it('envía con la configuración y adjuntos por cid', async () => {
    const servicio = new CorreoService(
      configCon({
        ENVIOS_HABILITADOS: 'true',
        MAIL_HOST: 'smtp.local',
        MAIL_PORT: '465',
        MAIL_USER: 'u',
        MAIL_PASSWORD: 'p',
        MAIL_FROM: 'Contraloría <c@local>',
        MAIL_SECURE: 'true',
      }),
    );
    const adjuntos = [
      { filename: 'i.png', content: Buffer.from('x'), cid: 'i' },
    ];
    const resultado = await servicio.enviar({
      para: 'a@b.mx',
      asunto: 'Asunto',
      html: '<img src="cid:i">',
      adjuntos,
    });
    expect(nodemailer.createTransport).toHaveBeenCalledWith({
      host: 'smtp.local',
      port: 465,
      secure: true,
      auth: { user: 'u', pass: 'p' },
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 30_000,
    });
    expect(resultado).toEqual({ simulado: false, capturado: false });
    expect(sendMail).toHaveBeenCalledWith({
      from: 'Contraloría <c@local>',
      to: 'a@b.mx',
      subject: 'Asunto',
      html: '<img src="cid:i">',
      attachments: adjuntos,
    });
  });

  describe('ENVIOS_HABILITADOS apagado', () => {
    const mensaje = {
      para: ['a@b.mx', 'c@d.mx'],
      asunto: 'Asunto',
      html: '<p>x</p>',
      adjuntos: [{ filename: 'i.png', content: Buffer.from('x') }],
    };

    it.each<Record<string, string>>([
      {},
      { ENVIOS_HABILITADOS: 'false' },
      { ENVIOS_HABILITADOS: '' },
    ])(
      'sin captura lanza error claro y no llama al transporte (%j)',
      async (extra) => {
        const servicio = new CorreoService(
          configCon({ MAIL_HOST: 'smtp.local', ...extra }),
        );
        const aviso = jest
          .spyOn(Logger.prototype, 'warn')
          .mockImplementation(() => undefined);
        await expect(servicio.enviar(mensaje)).rejects.toThrow(
          'No se pudo enviar el correo: el envío de correos no está activado',
        );
        expect(nodemailer.createTransport).not.toHaveBeenCalled();
        expect(sendMail).not.toHaveBeenCalled();
        const registro = String(aviso.mock.calls[0][0]);
        expect(registro).toContain('a@b.mx, c@d.mx');
        expect(registro).toContain('i.png');
        aviso.mockRestore();
      },
    );

    it('con CORREO_CAPTURA_HOST lo manda al buzón local, no al SMTP real', async () => {
      const servicio = new CorreoService(
        configCon({
          MAIL_HOST: 'smtp.real',
          CORREO_CAPTURA_HOST: 'mailpit:1025',
        }),
      );
      jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      await expect(servicio.enviar(mensaje)).resolves.toEqual({
        simulado: true,
        capturado: true,
      });
      expect(nodemailer.createTransport).toHaveBeenCalledTimes(1);
      expect(nodemailer.createTransport).toHaveBeenCalledWith(
        expect.objectContaining({ host: 'mailpit', port: 1025, secure: false }),
      );
      expect(sendMail).toHaveBeenCalledWith(
        expect.objectContaining({ to: mensaje.para, subject: 'Asunto' }),
      );
    });
  });

  describe('ENVIOS_HABILITADOS encendido y el envío falla', () => {
    const mensaje = { para: 'a@b.mx', asunto: 'x', html: '<p>x</p>' };
    const crear = () =>
      new CorreoService(
        configCon({ ENVIOS_HABILITADOS: 'true', MAIL_HOST: 'smtp.local' }),
      );

    beforeEach(() => {
      jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    });

    it.each([
      ['EENVELOPE', 'dirección del destinatario'],
      ['EAUTH', 'usuario o la contraseña'],
      ['ECONNECTION', 'no hay conexión'],
      ['ETIMEDOUT', 'no hay conexión'],
      ['EDNS', 'no hay conexión'],
      ['OTRO', 'Inténtalo más tarde'],
    ])('código %s da un mensaje claro', async (code, texto) => {
      sendMail.mockRejectedValue(
        Object.assign(new Error('detalle técnico interno'), { code }),
      );
      const error = await crear()
        .enviar(mensaje)
        .catch((e: Error) => e);
      expect((error as Error).message).toContain('No se pudo enviar el correo');
      expect((error as Error).message).toContain(texto);
      expect((error as Error).message).not.toContain('detalle técnico');
    });

    it('sin aceptados es error', async () => {
      sendMail.mockResolvedValue({ accepted: [], rejected: ['a@b.mx'] });
      await expect(crear().enviar(mensaje)).rejects.toThrow(
        'No se pudo enviar el correo',
      );
    });

    it('si el destinatario viene en rechazados es error', async () => {
      sendMail.mockResolvedValue({
        accepted: ['z@z.mx'],
        rejected: ['A@B.mx'],
      });
      await expect(crear().enviar(mensaje)).rejects.toThrow(
        'No se pudo enviar el correo',
      );
    });
  });
});
