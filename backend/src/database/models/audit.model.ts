import {
  Table,
  Column,
  Model,
  DataType,
  ForeignKey,
  BelongsTo,
} from 'sequelize-typescript';
import { User } from './user.model';

// Bitácora de cambios compartida con el sistema viejo (owen-it/laravel-auditing), base
// cddiputados. La tabla ya existe: este modelo solo la lee y escribe.
// old_values / new_values guardan JSON como texto ("[]" cuando no hay valores).
@Table({ tableName: 'audits', underscored: true, timestamps: true })
export class Audit extends Model {
  @Column({
    type: DataType.BIGINT.UNSIGNED,
    primaryKey: true,
    autoIncrement: true,
  })
  declare id: number;

  @Column({ type: DataType.STRING })
  declare userType: string | null;

  @ForeignKey(() => User)
  @Column({ type: DataType.BIGINT.UNSIGNED })
  declare userId: number | null;

  @BelongsTo(() => User, { constraints: false })
  declare usuario: User | null;

  @Column({ type: DataType.STRING, allowNull: false })
  declare event: string;

  @Column({ type: DataType.STRING, allowNull: false })
  declare auditableType: string;

  @Column({ type: DataType.BIGINT.UNSIGNED, allowNull: false })
  declare auditableId: number;

  @Column({ type: DataType.TEXT })
  declare oldValues: string | null;

  @Column({ type: DataType.TEXT })
  declare newValues: string | null;

  @Column({ type: DataType.TEXT })
  declare url: string | null;

  @Column({ type: DataType.STRING(45) })
  declare ipAddress: string | null;

  @Column({ type: DataType.STRING(1023) })
  declare userAgent: string | null;

  @Column({ type: DataType.STRING })
  declare tags: string | null;
}
