import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/sequelize';
import { Sequelize } from 'sequelize-typescript';
import { QueryTypes, Transaction } from 'sequelize';
import { encontrarOFallar } from '../common/db';
import { User } from '../database/models/user.model';
import { ServidorPublico } from '../database/models/servidor-publico.model';
import { TipoDepartamento } from '../database/models/tipo-departamento.model';
import { TipoDependencia } from '../database/models/tipo-dependencia.model';
import {
  MODEL_TYPE_USER,
  ModelHasRole,
} from '../database/models/model-has-role.model';
import { Rol } from '../database/models/rol.model';
import { Folio } from '../database/models/folio.model';
import { TipoDireccion } from '../database/models/tipo-direccion.model';
import { RegistroAuditoriaService } from '../auditoria/registro-auditoria.service';
import { TIPO_USUARIO } from '../auditoria/tipos';
import { PdfService } from '../documentos/pdf.service';
import { escaparHtml } from '../common/texto';
import { PlantillasService } from '../documentos/plantillas.service';
import { fechaLarga } from '../reportes/fechas-es';
import { ROLES_SIMCG } from '../roles/roles.constants';
import { hoyMexico } from '../common/fechas';
import { AccesoDto } from './dto/acceso.dto';
import { nombreFicha, numeroFicha } from './ficha';

const TIPO_OFICIO_ROLE = 1;

@Injectable()
export class UsuariosService {
  constructor(
    @InjectConnection() private readonly sequelize: Sequelize,
    @InjectModel(User) private readonly userModel: typeof User,
    @InjectModel(ServidorPublico)
    private readonly servidorModel: typeof ServidorPublico,
    @InjectModel(ModelHasRole)
    private readonly modelHasRoleModel: typeof ModelHasRole,
    @InjectModel(Rol) private readonly rolModel: typeof Rol,
    @InjectModel(Folio) private readonly folioModel: typeof Folio,
    private readonly pdf: PdfService,
    private readonly plantillas: PlantillasService,
    private readonly registroAuditoria: RegistroAuditoriaService,
  ) {}

  async listar() {
    const asignaciones = await this.modelHasRoleModel.findAll({
      where: { modelType: MODEL_TYPE_USER },
      include: [{ model: Rol, where: { name: [...ROLES_SIMCG] } }],
    });
    const ids = [...new Set(asignaciones.map((a) => a.modelId))];
    if (ids.length === 0) return [];

    const users = await this.userModel.findAll({
      where: { id: ids },
      include: [this.incluirServidor()],
    });
    const rolesPorUsuario = new Map<number, string[]>();
    for (const a of asignaciones) {
      const roles = rolesPorUsuario.get(a.modelId) ?? [];
      roles.push(a.rol.name);
      rolesPorUsuario.set(a.modelId, roles);
    }

    return users
      .map((u) => this.armarFila(u, rolesPorUsuario.get(u.id) ?? []))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }

  /**
   * Revisa a quién se le va a dar acceso: existencia del servidor público (incluso
   * dado de baja), cuenta en Declaranet y acceso actual a SIMCG. Solo lee.
   */
  async candidato(curp: string, actorId: number) {
    const servidor = await this.servidorModel.findOne({
      where: { curp },
      paranoid: false,
      include: [
        { model: TipoDependencia, paranoid: false },
        { model: TipoDireccion, paranoid: false },
      ],
    });
    if (!servidor) return { curp, estado: 'NO_EXISTE' as const };

    const datos = {
      curp,
      servidor: {
        id: servidor.id,
        nombreCompleto: [
          servidor.nombre,
          servidor.primerApellido,
          servidor.segundoApellido,
        ]
          .filter(Boolean)
          .join(' '),
        rfc:
          [servidor.rfc, servidor.homoclave].filter(Boolean).join('') || null,
        dependencia: servidor.dependencia?.nombre ?? null,
        direccion: servidor.direccion?.nombre ?? null,
        cargo: servidor.cargo ?? null,
      },
    };
    if (servidor.deletedAt)
      return { ...datos, estado: 'DADO_DE_BAJA' as const };

    const user = await this.userModel.findOne({
      where: { servidorPublicoId: servidor.id },
      order: [['id', 'ASC']],
    });
    if (!user) return { ...datos, estado: 'SIN_CUENTA' as const };

    const asignacion = await this.modelHasRoleModel.findOne({
      where: { modelType: MODEL_TYPE_USER, modelId: user.id },
      include: [{ model: Rol, where: { name: [...ROLES_SIMCG] } }],
    });
    const rol = user.verificacion && asignacion ? asignacion.rol.name : null;
    return {
      ...datos,
      estado: rol ? 'CON_ACCESO' : 'SIN_ACCESO',
      usuarioId: user.id,
      correo: user.email,
      rol,
      esPropio: user.id === actorId,
    };
  }

  async darAcceso(dto: AccesoDto, actorId: number) {
    const { userId, rolAnterior } = await this.sequelize.transaction(
      async (transaction) => {
        const servidor = await this.servidorModel.findOne({
          where: { curp: dto.curp },
          transaction,
        });
        if (!servidor) {
          throw new NotFoundException(
            'No existe registro del servidor público',
          );
        }

        const user = await this.userModel.findOne({
          where: { servidorPublicoId: servidor.id },
          order: [['id', 'ASC']],
          transaction,
        });
        if (!user) {
          throw new NotFoundException(
            'El servidor público no tiene usuario en Declaranet',
          );
        }

        if (user.id === actorId) {
          throw new BadRequestException('No puedes cambiar tu propio rol');
        }

        const rol = await this.rolModel.findOne({
          where: { name: dto.rol, guardName: 'web' },
          transaction,
        });
        if (!rol) {
          throw new BadRequestException('El rol no es válido');
        }

        const rolAnterior = user.verificacion
          ? await this.rolActual(user.id, transaction)
          : null;
        await user.update({ verificacion: true }, { transaction });
        // Un solo rol por usuario: se reemplazan los que tuviera.
        await this.modelHasRoleModel.destroy({
          where: { modelType: MODEL_TYPE_USER, modelId: user.id },
          transaction,
        });
        await this.modelHasRoleModel.create(
          { roleId: rol.id, modelType: MODEL_TYPE_USER, modelId: user.id },
          { transaction },
        );

        // Un usuario conserva su folio de ficha aunque se le cambie el rol.
        await this.folioDelUsuario(user.id, transaction);

        return { userId: user.id, rolAnterior };
      },
    );

    if (!rolAnterior) {
      await this.registrarAcceso(
        'access_granted',
        userId,
        actorId,
        undefined,
        dto.rol,
      );
    } else if (rolAnterior !== dto.rol) {
      await this.registrarAcceso(
        'role_changed',
        userId,
        actorId,
        rolAnterior,
        dto.rol,
      );
    }

    const user = await this.userModel.findByPk(userId, {
      include: [this.incluirServidor()],
    });
    return this.armarFila(user!, [dto.rol]);
  }

  /**
   * Ficha de registro de usuario (PDF A4). Si el usuario aún no tiene folio de
   * ficha se crea aquí, en la misma transacción que lee el consecutivo.
   */
  async fichaPdf(id: number): Promise<Buffer> {
    const datos = await this.sequelize.transaction(async (transaction) => {
      const user = await this.userModel.findByPk(id, {
        include: [
          {
            model: ServidorPublico,
            paranoid: false,
            include: [
              { model: TipoDependencia, paranoid: false },
              { model: TipoDireccion, paranoid: false },
            ],
          },
        ],
        transaction,
      });
      if (!user?.servidor) {
        throw new NotFoundException('Usuario no encontrado');
      }
      const asignacion = await this.modelHasRoleModel.findOne({
        where: { modelType: MODEL_TYPE_USER, modelId: id },
        include: [{ model: Rol, where: { name: [...ROLES_SIMCG] } }],
        transaction,
      });
      if (!asignacion) {
        throw new BadRequestException('El usuario no tiene acceso al sistema');
      }
      const folio = await this.folioDelUsuario(id, transaction);
      return { user, rol: asignacion.rol.name, folio };
    });

    const { user, rol, folio } = datos;
    const s = user.servidor;
    const direccion = s.direccion?.nombre?.trim();
    const html = this.plantillas.renderizar('ficha-usuario', {
      fecha: fechaLarga(hoyMexico()),
      numeroOficio: numeroFicha(folio.noFolio ?? '', this.anioDe(folio)),
      nombre: nombreFicha(s.nombre, s.primerApellido, s.segundoApellido),
      adscripcion: direccion
        ? `ADSCRITO A LA ${escaparHtml(direccion.toUpperCase())} <br />`
        : 'ADSCRITO',
      dependencia: (s.dependencia?.nombre ?? '').toUpperCase(),
      curp: (s.curp ?? '').toUpperCase(),
      email: user.email,
      rol: rol.toUpperCase(),
    });
    return this.pdf.generar(html, {
      formato: 'A4',
      margenes: { top: '3cm', right: '2cm', bottom: '2cm', left: '2cm' },
    });
  }

  async baja(id: number, actorId: number) {
    if (id === actorId) {
      throw new BadRequestException('No puedes darte de baja a ti mismo');
    }

    let rolAnterior: string | null = null;
    await this.sequelize.transaction(async (transaction) => {
      const user = await encontrarOFallar(
        this.userModel,
        id,
        'Usuario no encontrado',
        { transaction },
      );
      rolAnterior = await this.rolActual(id, transaction);
      await user.update({ verificacion: false }, { transaction });
      await this.modelHasRoleModel.destroy({
        where: { modelType: MODEL_TYPE_USER, modelId: id },
        transaction,
      });
    });
    await this.registrarAcceso(
      'access_revoked',
      id,
      actorId,
      rolAnterior ?? undefined,
    );

    return { mensaje: 'Usuario dado de baja' };
  }

  /** Nombre del rol que tiene hoy el usuario (null si no tiene). */
  private async rolActual(
    userId: number,
    transaction: Transaction,
  ): Promise<string | null> {
    const asignaciones = await this.modelHasRoleModel.findAll({
      where: { modelType: MODEL_TYPE_USER, modelId: userId },
      include: [{ model: Rol }],
      transaction,
    });
    return asignaciones[0]?.rol?.name ?? null;
  }

  private registrarAcceso(
    evento: 'access_granted' | 'access_revoked' | 'role_changed',
    usuarioAfectadoId: number,
    actorId: number,
    rolAnterior?: string,
    rolNuevo?: string,
  ): Promise<void> {
    return this.registroAuditoria.registrar({
      evento,
      tipo: TIPO_USUARIO,
      auditableId: usuarioAfectadoId,
      usuarioId: actorId,
      anteriores: rolAnterior ? { rol: rolAnterior } : undefined,
      nuevos: rolNuevo ? { rol: rolNuevo } : undefined,
    });
  }

  // Folio de la ficha (tipo 1): el primero del usuario; si no hay, se crea.
  private async folioDelUsuario(
    userId: number,
    transaction: Transaction,
  ): Promise<Folio> {
    const existente = await this.folioModel.findOne({
      where: {
        foliosableId: userId,
        foliosableType: MODEL_TYPE_USER,
        tipoOficioId: TIPO_OFICIO_ROLE,
      },
      order: [['id', 'ASC']],
      transaction,
    });
    if (existente) return existente;

    const noFolio = await this.siguienteFolio(transaction);
    return this.folioModel.create(
      {
        foliosableId: userId,
        foliosableType: MODEL_TYPE_USER,
        noFolio: String(noFolio),
        tipoOficioId: TIPO_OFICIO_ROLE,
      },
      { transaction },
    );
  }

  // Año del folio en hora de México (el viejo imprimía "2021" fijo).
  private anioDe(folio: Folio): number {
    const creado = folio.createdAt as Date | undefined;
    const fecha = creado ? new Date(creado) : new Date();
    return Number(hoyMexico(fecha).slice(0, 4));
  }

  // La columna no_folio es varchar: se compara como número y se bloquea la
  // lectura para que dos altas simultáneas no repitan consecutivo.
  private async siguienteFolio(transaction: Transaction): Promise<number> {
    const [fila] = await this.sequelize.query<{ maximo: string | null }>(
      'SELECT MAX(CAST(no_folio AS UNSIGNED)) AS maximo FROM folios FOR UPDATE',
      { type: QueryTypes.SELECT, transaction },
    );
    return Number(fila?.maximo ?? 0) + 1;
  }

  private incluirServidor() {
    return {
      model: ServidorPublico,
      paranoid: false,
      include: [
        { model: TipoDependencia, paranoid: false },
        { model: TipoDireccion, paranoid: false },
        { model: TipoDepartamento, paranoid: false },
      ],
    };
  }

  private armarFila(user: User, roles: string[]) {
    const s = user.servidor;
    return {
      id: user.id,
      nombre: s
        ? [s.nombre, s.primerApellido, s.segundoApellido]
            .filter(Boolean)
            .join(' ')
        : user.name,
      curp: s?.curp ?? null,
      dependencia: s?.dependencia?.nombre ?? null,
      direccion: s?.direccion?.nombre ?? null,
      departamento: s?.departamento?.nombre ?? null,
      email: user.email,
      roles,
      verificacion: !!user.verificacion,
    };
  }
}
