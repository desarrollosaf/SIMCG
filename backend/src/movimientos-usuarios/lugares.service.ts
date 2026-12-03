import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/sequelize';
import { LugarIp } from '../database/models/lugar-ip.model';
import { GuardarLugarIpDto } from './dto/lugar-ip.dto';
import { EntradaLugar, listaDeIps, resolverLugar } from './lugar';

export interface FilaLugarIp {
  id: number;
  nombre: string;
  ipORango: string;
}

// Nombres con los que se cargan las IPs que ya traía el .env.
const NOMBRE_SAF = 'SAF';
const NOMBRE_CONTRALORIA = 'CONTRALORÍA';

/**
 * Catálogo de lugares de conexión (tabla lugares_ip). Se mantiene en memoria y se
 * refresca cada vez que se edita; si la tabla está vacía al arrancar se carga una
 * sola vez con AUDITORIA_IPS_SAF y AUDITORIA_IPS_CONTRALORIA del .env.
 */
@Injectable()
export class LugaresService implements OnModuleInit {
  private readonly logger = new Logger(LugaresService.name);
  private cache: EntradaLugar[] | null = null;

  constructor(
    @InjectModel(LugarIp) private readonly lugarModel: typeof LugarIp,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      await this.cargarDesdeEnv();
    } catch (error) {
      // Sin la tabla (migración pendiente) la app arranca; los lugares salen como desconocidos.
      this.logger.warn(
        `No se pudo preparar el catálogo de lugares: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  /** Carga inicial: solo si nunca hubo lugares (ni borrados) en la tabla. */
  async cargarDesdeEnv(): Promise<number> {
    if ((await this.lugarModel.count({ paranoid: false })) > 0) return 0;
    const filas = [
      ...listaDeIps(this.config.get<string>('AUDITORIA_IPS_SAF')).map((ip) => ({
        nombre: NOMBRE_SAF,
        ipORango: ip,
      })),
      ...listaDeIps(this.config.get<string>('AUDITORIA_IPS_CONTRALORIA')).map(
        (ip) => ({ nombre: NOMBRE_CONTRALORIA, ipORango: ip }),
      ),
    ];
    if (filas.length === 0) return 0;
    await this.lugarModel.bulkCreate(filas);
    this.cache = null;
    this.logger.log(`Catálogo de lugares cargado desde .env: ${filas.length}`);
    return filas.length;
  }

  /** Catálogo en memoria (se vuelve a leer después de cada edición). */
  async catalogo(): Promise<EntradaLugar[]> {
    if (!this.cache) {
      const filas = await this.lugarModel.findAll({ order: [['id', 'ASC']] });
      this.cache = filas.map((f) => ({
        nombre: f.nombre,
        ipORango: f.ipORango,
      }));
    }
    return this.cache;
  }

  async resolver(ip: string | null | undefined): Promise<string> {
    return resolverLugar(ip, await this.catalogo());
  }

  async listar(): Promise<FilaLugarIp[]> {
    const filas = await this.lugarModel.findAll({
      order: [
        ['nombre', 'ASC'],
        ['id', 'ASC'],
      ],
    });
    return filas.map((f) => this.fila(f));
  }

  async crear(dto: GuardarLugarIpDto): Promise<FilaLugarIp> {
    await this.verificarUnico(dto.ipORango);
    const creado = await this.lugarModel.create({
      nombre: dto.nombre,
      ipORango: dto.ipORango,
    });
    this.cache = null;
    return this.fila(creado);
  }

  async actualizar(id: number, dto: GuardarLugarIpDto): Promise<FilaLugarIp> {
    const lugar = await this.buscar(id);
    await this.verificarUnico(dto.ipORango, id);
    await lugar.update({ nombre: dto.nombre, ipORango: dto.ipORango });
    this.cache = null;
    return this.fila(lugar);
  }

  async eliminar(id: number): Promise<{ mensaje: string }> {
    const lugar = await this.buscar(id);
    await lugar.destroy();
    this.cache = null;
    return { mensaje: 'Lugar eliminado' };
  }

  private async buscar(id: number): Promise<LugarIp> {
    const lugar = await this.lugarModel.findByPk(id);
    if (!lugar) throw new NotFoundException('El lugar no existe');
    return lugar;
  }

  private async verificarUnico(ipORango: string, excepto?: number) {
    const existente = await this.lugarModel.findOne({ where: { ipORango } });
    if (existente && existente.id !== excepto) {
      throw new ConflictException(
        `Ya existe un lugar con ${ipORango} (${existente.nombre})`,
      );
    }
  }

  private fila(lugar: LugarIp): FilaLugarIp {
    return { id: lugar.id, nombre: lugar.nombre, ipORango: lugar.ipORango };
  }
}
