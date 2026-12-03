import { catalogosVacios } from './campos-auditoria';
import {
  ContextoMovimientos,
  RegistroAudit,
  agruparRegistros,
  armarMovimiento,
  cambiosDelGrupo,
  tipoDeDeclaracion,
} from './movimientos-auditoria';
import {
  TIPO_DECLARACION,
  TIPO_LIBRO,
  TIPO_NOTIFICACION,
  TIPO_SERVIDOR,
  TIPO_USUARIO,
} from '../auditoria/tipos';

const registro = (extra: Partial<RegistroAudit> = {}): RegistroAudit => ({
  id: 1,
  userId: 8,
  event: 'updated',
  auditableType: TIPO_SERVIDOR,
  auditableId: 30,
  oldValues: '[]',
  newValues: '[]',
  ipAddress: '1.2.3.4',
  createdAt: new Date('2026-11-18T10:00:00Z'),
  ...extra,
});

const contexto = (): ContextoMovimientos => {
  const catalogos = catalogosVacios();
  catalogos.tipoMovimiento.set(1, 'INICIAL (INGRESO)');
  catalogos.tipoMovimiento.set(3, 'MODIFICACION');
  catalogos.motivo.set(1, 'DEFUNCIÓN');
  return {
    actores: new Map([[8, { nombre: 'ANA', primerApellido: 'PÉREZ' }]]),
    servidores: new Map([
      [
        30,
        {
          id: 30,
          nombre: 'JUAN',
          primerApellido: 'LÓPEZ',
          segundoApellido: 'GARCÍA',
          curp: 'LOGJ800101HMCPRN01',
        },
      ],
    ]),
    declaraciones: new Map([[500, { servidorId: 30, tipoMovimientoId: 1 }]]),
    servidorDeUsuario: new Map([[77, 30]]),
    catalogos,
    motivos: [],
  };
};

const frase = (r: RegistroAudit[], ctx = contexto()) =>
  armarMovimiento(agruparRegistros(r)[0], ctx).frase;

describe('agruparRegistros', () => {
  it('une usuario, sujeto, acción y segundo iguales; separa lo demás', () => {
    const grupos = agruparRegistros([
      registro({ id: 49177 }),
      registro({ id: 49178 }),
      registro({ id: 49179, userId: 9 }),
      registro({ id: 49180, auditableId: 31 }),
      registro({ id: 49181, createdAt: new Date('2026-11-18T10:00:01Z') }),
      registro({ id: 49182, event: 'deleted' }),
    ]);
    expect(grupos).toHaveLength(5);
    const juntos = grupos.find((g) => g.registros.length === 2);
    expect(juntos?.registros.map((r) => r.id)).toEqual([49177, 49178]);
  });

  it('ordena del más reciente al más antiguo', () => {
    const grupos = agruparRegistros([
      registro({ id: 1, createdAt: new Date('2026-11-18T10:00:00Z') }),
      registro({ id: 2, createdAt: new Date('2026-11-18T11:00:00Z') }),
    ]);
    expect(grupos.map((g) => g.registros[0].id)).toEqual([2, 1]);
  });
});

describe('cambiosDelGrupo', () => {
  it('toma el primer valor anterior y el último nuevo; lo que vuelve a su valor no cuenta', () => {
    const [grupo] = agruparRegistros([
      registro({
        id: 1,
        oldValues: '{"presenta_version_larga":true,"cargo":"A"}',
        newValues: '{"presenta_version_larga":false,"cargo":"B"}',
      }),
      registro({
        id: 2,
        oldValues: '{"presenta_version_larga":false,"cargo":"B"}',
        newValues: '{"presenta_version_larga":true,"cargo":"C"}',
      }),
    ]);
    expect(cambiosDelGrupo(grupo, catalogosVacios())).toEqual([
      { campo: 'Cargo', antes: 'A', despues: 'C' },
    ]);
  });

  it('altas muestran lo capturado sin vacíos ni ids de contexto', () => {
    const [grupo] = agruparRegistros([
      registro({
        event: 'created',
        oldValues: '[]',
        newValues:
          '{"servidor_publico_id":5,"cargo":"AUDITOR","nivel_cargo":" 14-3 ","observaciones":null,"id":9}',
      }),
    ]);
    expect(cambiosDelGrupo(grupo, catalogosVacios())).toEqual([
      { campo: 'Cargo', antes: null, despues: 'AUDITOR' },
      { campo: 'Nivel del cargo', antes: null, despues: '14-3' },
    ]);
  });

  it('bajas muestran los valores anteriores', () => {
    const [grupo] = agruparRegistros([
      registro({ event: 'deleted', oldValues: '{"cargo":"AUDITOR"}' }),
    ]);
    expect(cambiosDelGrupo(grupo, catalogosVacios())).toEqual([
      { campo: 'Cargo', antes: 'AUDITOR', despues: null },
    ]);
  });
});

describe('frases', () => {
  it('servidor público: cambio, alta y baja', () => {
    expect(
      frase([
        registro({
          oldValues: '{"cargo":"A","nivel_cargo":"01-1"}',
          newValues: '{"cargo":"B","nivel_cargo":"02-3"}',
        }),
      ]),
    ).toBe('Ana Pérez cambió 2 datos de JUAN LÓPEZ GARCÍA');
    expect(
      frase([
        registro({ oldValues: '{"cargo":"A"}', newValues: '{"cargo":"B"}' }),
      ]),
    ).toBe('Ana Pérez cambió 1 dato de JUAN LÓPEZ GARCÍA');
    expect(
      frase([registro({ event: 'created', newValues: '{"cargo":"B"}' })]),
    ).toBe('Ana Pérez dio de alta a JUAN LÓPEZ GARCÍA');
    expect(
      frase([registro({ event: 'deleted', oldValues: '{"cargo":"B"}' })]),
    ).toBe('Ana Pérez dio de baja a JUAN LÓPEZ GARCÍA');
  });

  it('declaración: no obligada, obligada, cambio general y alta', () => {
    const base = { auditableType: TIPO_DECLARACION, auditableId: 500 };
    expect(
      frase([
        registro({
          ...base,
          oldValues: '{"obligado":1,"motivo_no_obligado_id":null}',
          newValues: '{"obligado":0,"motivo_no_obligado_id":"1"}',
        }),
      ]),
    ).toBe(
      'Ana Pérez cambió 2 datos de la declaración inicial de JUAN LÓPEZ GARCÍA',
    );
    expect(
      frase([
        registro({
          ...base,
          oldValues: '{"obligado":1}',
          newValues: '{"obligado":0}',
        }),
      ]),
    ).toBe(
      'Ana Pérez marcó como no obligada la declaración inicial de JUAN LÓPEZ GARCÍA',
    );
    expect(
      frase([
        registro({
          ...base,
          oldValues: '{"obligado":0}',
          newValues: '{"obligado":1}',
        }),
      ]),
    ).toContain('marcó como obligada');
    expect(
      frase([
        registro({ ...base, event: 'created', newValues: '{"cargo":"X"}' }),
      ]),
    ).toBe('Ana Pérez registró la declaración inicial de JUAN LÓPEZ GARCÍA');
  });

  it('sesión, accesos y roles', () => {
    const sesion = { auditableType: TIPO_USUARIO, auditableId: 8 };
    expect(frase([registro({ ...sesion, event: 'login' })])).toBe(
      'Ana Pérez inició sesión',
    );
    expect(frase([registro({ ...sesion, event: 'login_failed' })])).toBe(
      'Ana Pérez intentó iniciar sesión sin éxito',
    );
    const usuario = { auditableType: TIPO_USUARIO, auditableId: 77 };
    expect(
      frase([
        registro({
          ...usuario,
          event: 'access_granted',
          newValues: '{"rol":"Consulta"}',
        }),
      ]),
    ).toBe(
      'Ana Pérez dio acceso al sistema a JUAN LÓPEZ GARCÍA con el rol Consulta',
    );
    expect(frase([registro({ ...usuario, event: 'access_revoked' })])).toBe(
      'Ana Pérez quitó el acceso al sistema a JUAN LÓPEZ GARCÍA',
    );
    expect(
      frase([
        registro({
          ...usuario,
          event: 'role_changed',
          oldValues: '{"rol":"Consulta"}',
          newValues: '{"rol":"Registro"}',
        }),
      ]),
    ).toBe(
      'Ana Pérez cambió el rol de JUAN LÓPEZ GARCÍA de Consulta a Registro',
    );
  });

  it('actas, oficios y notificaciones', () => {
    expect(
      frase([
        registro({
          event: 'acta_uploaded',
          auditableType: TIPO_LIBRO,
          auditableId: 3,
          newValues: '{"tipo":"modificacion","anio":2026}',
        }),
      ]),
    ).toBe(
      'Ana Pérez subió el acta de cierre de declaraciones de modificación del año 2026',
    );
    expect(
      frase([
        registro({
          event: 'oficio_generated',
          auditableType: TIPO_DECLARACION,
          auditableId: 500,
          newValues: '{"oficio":"preventivo","folio":"12/2026"}',
        }),
      ]),
    ).toBe(
      'Ana Pérez generó el oficio preventivo (folio 12/2026) para JUAN LÓPEZ GARCÍA',
    );
    expect(
      frase([
        registro({
          event: 'notification_sent',
          auditableType: TIPO_NOTIFICACION,
          auditableId: 0,
          newValues:
            '{"encabezado":"Aviso","total":10,"enviados":9,"fallidos":1}',
        }),
      ]),
    ).toBe(
      'Ana Pérez envió la notificación «Aviso» a 9 de 10 servidores públicos',
    );
  });

  it('sin actor conocido ni servidor público no truena', () => {
    const ctx = contexto();
    ctx.servidores.clear();
    expect(frase([registro({ userId: 99, auditableId: 31 })], ctx)).toBe(
      'Un usuario desconocido guardó los datos de Servidor público 31 sin cambios',
    );
  });
});

describe('armarMovimiento', () => {
  it('entrega sujeto con CURP, cambios, IP y motivo del activity_log', () => {
    const ctx = contexto();
    ctx.motivos = [
      {
        tipo: TIPO_SERVIDOR,
        sujetoId: 30,
        usuarioId: 8,
        tiempo: new Date('2026-11-18T10:00:01Z').getTime(),
        motivo: 'Corrección de nivel',
      },
    ];
    const m = armarMovimiento(
      agruparRegistros([
        registro({
          oldValues: '{"nivel_cargo":"01-1"}',
          newValues: '{"nivel_cargo":"02-3"}',
        }),
      ])[0],
      ctx,
    );
    expect(m).toMatchObject({
      accion: 'cambios',
      usuario: 'ANA PÉREZ',
      sujeto: {
        id: 30,
        nombre: 'JUAN LÓPEZ GARCÍA',
        curp: 'LOGJ800101HMCPRN01',
      },
      cambios: [{ campo: 'Nivel del cargo', antes: '01-1', despues: '02-3' }],
      motivo: 'Corrección de nivel',
      ip: '1.2.3.4',
    });
  });

  it('si el servidor público ya no existe usa los datos del propio movimiento', () => {
    const ctx = contexto();
    ctx.servidores.clear();
    const m = armarMovimiento(
      agruparRegistros([
        registro({
          event: 'created',
          newValues:
            '{"nombre":"DAVID","primer_apellido":"ROMERO","segundo_apellido":"MARTINEZ","curp":"ROMD010110HMCMRVA0"}',
        }),
      ])[0],
      ctx,
    );
    expect(m.sujeto).toEqual({
      id: 30,
      nombre: 'DAVID ROMERO MARTINEZ',
      curp: 'ROMD010110HMCMRVA0',
    });
  });
});

describe('tipoDeDeclaracion', () => {
  it('traduce los tipos conocidos y usa el catálogo para los demás', () => {
    const c = catalogosVacios();
    c.tipoMovimiento.set(9, 'ESPECIAL');
    expect(tipoDeDeclaracion(1, c)).toBe('inicial');
    expect(tipoDeDeclaracion(4, c)).toBe('de conclusión');
    expect(tipoDeDeclaracion(9, c)).toBe('especial');
    expect(tipoDeDeclaracion(null, c)).toBe('');
  });
});
