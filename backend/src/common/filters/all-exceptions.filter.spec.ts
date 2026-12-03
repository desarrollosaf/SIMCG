import {
  ArgumentsHost,
  BadRequestException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter';

const ejecutar = (excepcion: unknown) => {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ method: 'GET', originalUrl: '/api/x' }),
    }),
  } as unknown as ArgumentsHost;
  new AllExceptionsFilter().catch(excepcion, host);
  const llamadaStatus = status.mock.calls[0] as [number];
  const llamadaJson = json.mock.calls[0] as [
    { message: string; codigo?: string },
  ];
  return { status: llamadaStatus[0], cuerpo: llamadaJson[0] };
};

describe('AllExceptionsFilter', () => {
  it('ruta inexistente: 404 genérico sin repetir la ruta ni el verbo', () => {
    const r = ejecutar(new NotFoundException('Cannot GET /api/secreto'));
    expect(r.status).toBe(404);
    expect(r.cuerpo).toEqual({
      statusCode: 404,
      message: 'Recurso no encontrado',
    });
  });

  it('un 404 propio del sistema conserva su mensaje', () => {
    const r = ejecutar(new NotFoundException('Movimiento no encontrado'));
    expect(r.cuerpo.message).toBe('Movimiento no encontrado');
  });

  it('JSON mal formado: 400 genérico en español', () => {
    const r = ejecutar(
      new BadRequestException('Unexpected token } in JSON at position 5', {
        cause: new SyntaxError('x'),
      }),
    );
    expect(r.status).toBe(400);
    expect(r.cuerpo.message).toBe('La solicitud no es válida.');
  });

  it('405 genérico', () => {
    expect(ejecutar(new HttpException('x', 405)).cuerpo.message).toBe(
      'Método no permitido',
    );
  });

  it('error inesperado: no devuelve stack ni el texto original', () => {
    const r = ejecutar(new Error('SequelizeDatabaseError tabla users'));
    expect(r.status).toBe(500);
    expect(JSON.stringify(r.cuerpo)).not.toContain('Sequelize');
    expect(r.cuerpo.codigo).toBeDefined();
  });
});
