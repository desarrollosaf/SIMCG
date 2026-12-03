import { Table, Column, Model, DataType } from 'sequelize-typescript';

// Catálogo de lugares de conexión: una IP exacta o un rango CIDR IPv4 con su nombre.
@Table({
  tableName: 'lugares_ip',
  underscored: true,
  timestamps: true,
  paranoid: true,
})
export class LugarIp extends Model {
  @Column({
    type: DataType.BIGINT.UNSIGNED,
    primaryKey: true,
    autoIncrement: true,
  })
  declare id: number;

  @Column({ type: DataType.STRING(100), allowNull: false })
  declare nombre: string;

  @Column({ type: DataType.STRING(45), allowNull: false, field: 'ip_o_rango' })
  declare ipORango: string;
}
