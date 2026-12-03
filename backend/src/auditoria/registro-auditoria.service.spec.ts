import { getModelToken } from '@nestjs/sequelize';
import { Test } from '@nestjs/testing';
import { Audit } from '../database/models/audit.model';
import { conContextoAuditoria } from './contexto-auditoria';
import { RegistroAuditoriaService } from './registro-auditoria.service';
import { TIPO_LIBRO, TIPO_USUARIO } from './tipos';

describe('RegistroAuditoriaService', () => {
  const auditModel = { create: jest.fn() };
  let servicio: RegistroAuditoriaService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const modulo = await Test.createTestingModule({
      providers: [
        RegistroAuditoriaService,
        { provide: getModelToken(Audit), useValue: auditModel },
      ],
    }).compile();
    servicio = modulo.get(RegistroAuditoriaService);
  });

  it('guarda el evento con el usuario, la IP y la URL de la petición', async () => {
    await conContextoAuditoria(
      { usuarioId: 5, ip: '1.2.3.4', url: 'http://x/y', userAgent: 'ua' },
      () =>
        servicio.registrar({
          evento: 'acta_uploaded',
          tipo: TIPO_LIBRO,
          auditableId: 9,
          nuevos: { tipo: 'inicial', anio: 2026 },
        }),
    );
    expect(auditModel.create).toHaveBeenCalledWith({
      userType: TIPO_USUARIO,
      userId: 5,
      event: 'acta_uploaded',
      auditableType: TIPO_LIBRO,
      auditableId: 9,
      oldValues: '[]',
      newValues: '{"tipo":"inicial","anio":2026}',
      url: 'http://x/y',
      ipAddress: '1.2.3.4',
      userAgent: 'ua',
    });
  });

  it('el usuario explícito gana sobre el del contexto (inicio de sesión)', async () => {
    await conContextoAuditoria(
      { usuarioId: null, ip: '1.2.3.4', url: null, userAgent: null },
      () =>
        servicio.registrar({
          evento: 'login',
          tipo: TIPO_USUARIO,
          auditableId: 7,
          usuarioId: 7,
        }),
    );
    expect(auditModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 7, ipAddress: '1.2.3.4' }),
    );
  });

  it('sin petición en curso guarda IP nula y no falla', async () => {
    await servicio.registrar({
      evento: 'login',
      tipo: TIPO_USUARIO,
      auditableId: 7,
      usuarioId: 7,
    });
    expect(auditModel.create).toHaveBeenCalledWith(
      expect.objectContaining({ ipAddress: null, url: null }),
    );
  });

  it('si la bitácora falla no lanza error', async () => {
    auditModel.create.mockRejectedValueOnce(new Error('bd caída'));
    await expect(
      servicio.registrar({
        evento: 'login',
        tipo: TIPO_USUARIO,
        auditableId: 1,
        usuarioId: 1,
      }),
    ).resolves.toBeUndefined();
  });
});
