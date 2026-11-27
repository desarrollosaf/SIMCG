import { Table, Column, Model, DataType } from 'sequelize-typescript';

// Tipo con el que el sistema viejo (Laravel, relación polimórfica) guarda las
// aclaraciones de un documento del SAT. En la base va con una sola diagonal.
export const TIPO_ACLARACION_DOCUMENTO_SAT = 'App\\DocumentoSat';

// Base declaranet (conexión 'declaranet'). Aclaraciones que el servidor
// público captura sobre una sección de su declaración; aquí solo se leen.
@Table({
  tableName: 'aclaraciones',
  underscored: true,
  timestamps: true,
  paranoid: true,
})
export class Aclaracion extends Model {
  @Column({
    type: DataType.BIGINT.UNSIGNED,
    primaryKey: true,
    autoIncrement: true,
  })
  declare id: number;

  @Column({ type: DataType.BIGINT, allowNull: false })
  declare aclaracionableId: number;

  @Column({ type: DataType.STRING, allowNull: false })
  declare aclaracionableType: string;
}
