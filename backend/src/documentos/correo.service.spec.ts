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
    sendMail.mockResolvedValue({ messageId: 'abc' });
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
      'El correo no está configurado',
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
    ])('no llama al transporte y devuelve simulado (%j)', async (extra) => {
      const servicio = new CorreoService(
        configCon({ MAIL_HOST: 'smtp.local', ...extra }),
      );
      const aviso = jest
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined);
      await expect(servicio.enviar(mensaje)).resolves.toEqual({
        simulado: true,
        capturado: false,
      });
      expect(nodemailer.createTransport).not.toHaveBeenCalled();
      expect(sendMail).not.toHaveBeenCalled();
      const registro = String(aviso.mock.calls[0][0]);
      expect(registro).toContain('a@b.mx, c@d.mx');
      expect(registro).toContain('Asunto');
      expect(registro).toContain('i.png');
      aviso.mockRestore();
    });

    it('apagado no exige MAIL_HOST', async () => {
      const servicio = new CorreoService(configCon({}));
      jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      await expect(servicio.enviar(mensaje)).resolves.toEqual({
        simulado: true,
        capturado: false,
      });
    });

    it('con CORREO_CAPTURA_HOST lo manda al buzón de pruebas, no al SMTP real', async () => {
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
      expect(nodemailer.createTransport).toHaveBeenCalledWith({
        host: 'mailpit',
        port: 1025,
        secure: false,
      });
      expect(sendMail).toHaveBeenCalledWith(
        expect.objectContaining({ to: mensaje.para, subject: 'Asunto' }),
      );
    });
  });
});
