import { BadGatewayException } from '@nestjs/common';
import { DeclaranetService, MARGEN_EXPIRACION_MS } from './declaranet.service';

// Valores de prueba inventados; no son credenciales reales.
const ENTORNO = {
  DECLARANET_API_URL: 'https://declaranet.test/',
  DECLARANET_CLIENT_ID: 'id-fiscal',
  DECLARANET_CLIENT_SECRET: 'secreto-fiscal',
  DECLARANET_CLIENT_ID_ACL: 'id-acl',
  DECLARANET_CLIENT_SECRET_ACL: 'secreto-acl',
  DECLARANET_USERNAME: 'usuario-prueba',
  DECLARANET_PASSWORD: 'clave-prueba',
};

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status });
const pdf = (texto = '%PDF-1.4') => new Response(texto, { status: 200 });

describe('DeclaranetService', () => {
  let servicio: DeclaranetService;
  let fetchMock: jest.SpiedFunction<typeof fetch>;
  let entornoOriginal: NodeJS.ProcessEnv;
  let ahora: number;

  type Peticion = [
    string,
    {
      headers: Record<string, string>;
      body?: URLSearchParams;
      signal?: AbortSignal;
    },
  ];
  const peticion = (i: number) =>
    fetchMock.mock.calls[i] as unknown as Peticion;
  const llamadas = (parte: string) =>
    (fetchMock.mock.calls as unknown as Peticion[]).filter(([url]) =>
      url.includes(parte),
    );
  const cuerpoToken = (i: number): URLSearchParams =>
    llamadas('/oauth/token')[i][1].body as URLSearchParams;

  beforeEach(() => {
    entornoOriginal = { ...process.env };
    Object.assign(process.env, ENTORNO);
    servicio = new DeclaranetService();
    fetchMock = jest.spyOn(global, 'fetch');
    ahora = 1_000_000;
    jest.spyOn(Date, 'now').mockImplementation(() => ahora);
  });

  afterEach(() => {
    process.env = entornoOriginal;
    jest.restoreAllMocks();
  });

  it('pide token con grant password y scope read y descarga el PDF fiscal', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ access_token: 'T1', expires_in: 3600 }))
      .mockResolvedValueOnce(pdf());

    const buffer = await servicio.documentoFiscal(7);

    expect(buffer.toString()).toBe('%PDF-1.4');
    const [urlToken] = peticion(0);
    expect(urlToken).toBe('https://declaranet.test/oauth/token');
    const cuerpo = cuerpoToken(0);
    expect(cuerpo.get('grant_type')).toBe('password');
    expect(cuerpo.get('scope')).toBe('read');
    expect(cuerpo.get('client_id')).toBe('id-fiscal');
    const [urlArchivo, opciones] = peticion(1);
    expect(urlArchivo).toBe('https://declaranet.test/api/get_file/7');
    expect(opciones.headers.Authorization).toBe('Bearer T1');
    expect(opciones.signal).toBeDefined();
  });

  it('la aclaración usa su propio cliente y su propia ruta', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ access_token: 'TA', expires_in: 3600 }))
      .mockResolvedValueOnce(pdf());

    await servicio.documentoAclaracion(9);

    expect(cuerpoToken(0).get('client_id')).toBe('id-acl');
    expect(cuerpoToken(0).get('client_secret')).toBe('secreto-acl');
    expect(peticion(1)[0]).toBe(
      'https://declaranet.test/api/get_file/aclaracion/9',
    );
  });

  it('reutiliza el token mientras no venza', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ access_token: 'T1', expires_in: 3600 }))
      .mockImplementation(() => Promise.resolve(pdf()));

    await servicio.documentoFiscal(1);
    await servicio.documentoFiscal(2);

    expect(llamadas('/oauth/token')).toHaveLength(1);
  });

  it('guarda un token por cliente: el fiscal no reutiliza el de aclaraciones', async () => {
    fetchMock
      .mockResolvedValueOnce(
        json({ access_token: 'T-FISCAL', expires_in: 3600 }),
      )
      .mockResolvedValueOnce(pdf())
      .mockResolvedValueOnce(json({ access_token: 'T-ACL', expires_in: 3600 }))
      .mockResolvedValueOnce(pdf());

    await servicio.documentoFiscal(1);
    await servicio.documentoAclaracion(2);

    expect(llamadas('/oauth/token')).toHaveLength(2);
    expect(peticion(1)[1].headers.Authorization).toBe('Bearer T-FISCAL');
    expect(peticion(3)[1].headers.Authorization).toBe('Bearer T-ACL');
  });

  it('reutiliza el token hasta un minuto antes de que expire', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ access_token: 'T1', expires_in: 600 }))
      .mockImplementation(() => Promise.resolve(pdf()));

    await servicio.documentoFiscal(1);
    ahora += 600_000 - MARGEN_EXPIRACION_MS - 1;
    await servicio.documentoFiscal(1);

    expect(llamadas('/oauth/token')).toHaveLength(1);
  });

  it('con el token vencido pide uno nuevo', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ access_token: 'T1', expires_in: 600 }))
      .mockResolvedValueOnce(pdf())
      .mockResolvedValueOnce(json({ access_token: 'T2', expires_in: 600 }))
      .mockResolvedValueOnce(pdf());

    await servicio.documentoFiscal(1);
    ahora += 600_000 - MARGEN_EXPIRACION_MS;
    await servicio.documentoFiscal(1);

    expect(llamadas('/oauth/token')).toHaveLength(2);
    expect(peticion(3)[1].headers.Authorization).toBe('Bearer T2');
  });

  it('si Declaranet responde 401 renueva el token y reintenta una vez', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ access_token: 'T1', expires_in: 3600 }))
      .mockResolvedValueOnce(new Response('', { status: 401 }))
      .mockResolvedValueOnce(json({ access_token: 'T2', expires_in: 3600 }))
      .mockResolvedValueOnce(pdf());

    const buffer = await servicio.documentoFiscal(1);

    expect(buffer.length).toBeGreaterThan(0);
    expect(llamadas('/oauth/token')).toHaveLength(2);
  });

  it('sin variables configuradas responde 502 sin llamar a Declaranet', async () => {
    delete process.env.DECLARANET_CLIENT_ID_ACL;

    await expect(servicio.documentoAclaracion(1)).rejects.toThrow(
      BadGatewayException,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('credenciales rechazadas: 502 con mensaje en español', async () => {
    fetchMock.mockResolvedValueOnce(json({ error: 'invalid_client' }, 401));

    await expect(servicio.documentoFiscal(1)).rejects.toMatchObject({
      status: 502,
      message:
        'Declaranet rechazó las credenciales de acceso. Avisa al administrador.',
    });
  });

  it('respuesta de token sin access_token: 502', async () => {
    fetchMock.mockResolvedValueOnce(json({}));

    await expect(servicio.documentoFiscal(1)).rejects.toBeInstanceOf(
      BadGatewayException,
    );
  });

  it('documento inexistente en Declaranet (404): 502 que lo dice', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ access_token: 'T1', expires_in: 3600 }))
      .mockResolvedValueOnce(new Response('', { status: 404 }));

    await expect(servicio.documentoFiscal(1)).rejects.toMatchObject({
      status: 502,
      message: 'Declaranet no tiene el documento solicitado.',
    });
  });

  it('error 500 de Declaranet: 502 con mensaje genérico', async () => {
    fetchMock
      .mockResolvedValueOnce(json({ access_token: 'T1', expires_in: 3600 }))
      .mockResolvedValueOnce(new Response('', { status: 500 }));

    await expect(servicio.documentoFiscal(1)).rejects.toMatchObject({
      status: 502,
      message:
        'No se pudo consultar el documento en Declaranet. Intenta de nuevo más tarde.',
    });
  });

  it('timeout o red caída: 502 y no filtra el detalle del error', async () => {
    fetchMock.mockRejectedValueOnce(new Error('connect ECONNREFUSED 10.0.0.9'));

    const error = await servicio.documentoFiscal(1).catch((e: Error) => e);

    expect(error).toBeInstanceOf(BadGatewayException);
    expect((error as Error).message).not.toContain('10.0.0.9');
  });
});
