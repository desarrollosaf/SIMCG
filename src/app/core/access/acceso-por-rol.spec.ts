import {
  ROLES_SIMCG,
  Seccion,
  puedeEditarServidores,
  puedeRegistrarMovimientos,
  puedeVer,
} from './acceso-por-rol';

describe('acciones de Servidores', () => {
  it('como el sistema viejo, todos los roles del padrón editan servidores', () => {
    expect(ROLES_SIMCG.filter((r) => puedeEditarServidores([r]))).toEqual([...ROLES_SIMCG]);
    expect(puedeEditarServidores(['Otro'])).toBe(false);
    expect(puedeEditarServidores(null)).toBe(false);
  });

  it('Estadistica (No_edit en el viejo) no registra movimientos', () => {
    expect(ROLES_SIMCG.filter((r) => puedeRegistrarMovimientos([r]))).toEqual([
      'Administrador',
      'Registro',
      'Consulta',
      'Estadistica2',
    ]);
    expect(puedeRegistrarMovimientos(null)).toBe(false);
  });
});

describe('puedeVer', () => {
  const todas: Seccion[] = [
    'servidores',
    'carga-registros',
    'libros-cierre',
    'deteccion',
    'reportes',
    'declaraciones',
    'notificaciones',
    'estadisticas',
    'administracion',
  ];

  it('Administrador ve todo', () => {
    for (const seccion of todas) {
      expect(puedeVer(['Administrador'], seccion)).toBe(true);
    }
  });

  it('Registro ve solo Servidores y Carga de registros', () => {
    const visibles = todas.filter((s) => puedeVer(['Registro'], s));
    expect(visibles).toEqual(['servidores', 'carga-registros']);
  });

  it('Consulta ve Servidores, Detección, Reportes y Estadísticas, no Declaraciones', () => {
    const visibles = todas.filter((s) => puedeVer(['Consulta'], s));
    expect(visibles).toEqual(['servidores', 'deteccion', 'reportes', 'estadisticas']);
  });

  it('Estadistica ve Servidores, Detección y Estadísticas (como en el viejo)', () => {
    const visibles = todas.filter((s) => puedeVer(['Estadistica'], s));
    expect(visibles).toEqual(['servidores', 'deteccion', 'estadisticas']);
  });

  it('Estadistica2 ve Servidores, Detección y Estadísticas', () => {
    const visibles = todas.filter((s) => puedeVer(['Estadistica2'], s));
    expect(visibles).toEqual(['servidores', 'deteccion', 'estadisticas']);
  });

  it('Declaraciones es solo del Administrador', () => {
    const roles = ROLES_SIMCG.filter((r) => puedeVer([r], 'declaraciones'));
    expect(roles).toEqual(['Administrador']);
  });

  it('sin roles o con un rol desconocido no ve nada', () => {
    for (const seccion of todas) {
      expect(puedeVer([], seccion)).toBe(false);
      expect(puedeVer(null, seccion)).toBe(false);
      expect(puedeVer(['usuario'], seccion)).toBe(false);
    }
  });

  it('expone los cinco roles de la base', () => {
    expect([...ROLES_SIMCG]).toEqual([
      'Administrador',
      'Registro',
      'Consulta',
      'Estadistica',
      'Estadistica2',
    ]);
  });
});
