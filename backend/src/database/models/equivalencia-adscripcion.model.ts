import { Table, Column, Model, DataType } from 'sequelize-typescript';

export type NivelAdscripcion = 'dependencia' | 'direccion' | 'departamento';

// Equivalencia confirmada: (nivel, clave, nombre y contexto del archivo) -> id del
// catálogo. Los textos se guardan normalizados. catalogoId 0 = sin dirección/departamento.
@Table({
  tableName: 'equivalencias_adscripcion',
  underscored: true,
  timestamps: true,
  paranoid: false,
})
export class EquivalenciaAdscripcion extends Model {
  @Column({
    type: DataType.BIGINT.UNSIGNED,
    primaryKey: true,
    autoIncrement: true,
  })
  declare id: number;

  @Column({ type: DataType.STRING(20), allowNull: false })
  declare nivel: NivelAdscripcion;

  @Column({ type: DataType.STRING(60), allowNull: false, defaultValue: '' })
  declare claveArchivo: string;

  @Column({ type: DataType.STRING(191), allowNull: false })
  declare nombreArchivo: string;

  @Column({ type: DataType.STRING(191), allowNull: false, defaultValue: '' })
  declare contexto: string;

  @Column({ type: DataType.BIGINT.UNSIGNED, allowNull: false })
  declare catalogoId: number;
}
