import { NotFoundException } from '@nestjs/common';
import type { Attributes, FindOptions, Model, ModelStatic } from 'sequelize';

// Busca por llave primaria y lanza 404 con el mensaje dado si no existe.
export async function encontrarOFallar<M extends Model>(
  modelo: ModelStatic<M>,
  id: number,
  mensaje: string,
  opciones?: Omit<FindOptions<Attributes<M>>, 'where'>,
): Promise<M> {
  const registro = opciones
    ? await modelo.findByPk(id, opciones)
    : await modelo.findByPk(id);
  if (!registro) throw new NotFoundException(mensaje);
  return registro;
}
