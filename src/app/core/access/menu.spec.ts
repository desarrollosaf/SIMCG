import { MENU, aplanarMenu, esGrupo, menuParaRoles, rutaActiva } from './menu';

const etiquetas = (roles: string[]) => menuParaRoles(roles).map((e) => e.etiqueta);

describe('menuParaRoles', () => {
  it('Administrador ve todo el menú', () => {
    expect(etiquetas(['Administrador'])).toEqual([
      'Inicio',
      'Padrón de obligados',
      'Declaraciones',
      'Detección de omisos',
      'Reportes',
      'Estadísticas por tipo',
      'Notificaciones',
      'Administración',
    ]);
  });

  it('Registro solo ve Inicio y Padrón (sin carga No Obligados)', () => {
    const menu = menuParaRoles(['Registro']);
    expect(menu.map((e) => e.etiqueta)).toEqual(['Inicio', 'Padrón de obligados']);
    const padron = menu[1];
    expect(esGrupo(padron) && padron.hijos.map((h) => h.ruta)).toEqual([
      '/padron/servidores',
      '/padron/carga-registros',
    ]);
  });

  it('Consulta ve detección, reportes y estadísticas pero no Notificaciones ni Administración', () => {
    const nombres = etiquetas(['Consulta']);
    expect(nombres).toContain('Detección de omisos');
    expect(nombres).toContain('Reportes');
    expect(nombres).toContain('Estadísticas por tipo');
    expect(nombres).not.toContain('Notificaciones');
    expect(nombres).not.toContain('Administración');
    expect(nombres).not.toContain('Declaraciones');
  });

  it('Estadistica y Estadistica2 ven Padrón, Omisos y Estadísticas; ninguno ve Reportes', () => {
    const esperado = [
      'Inicio',
      'Padrón de obligados',
      'Detección de omisos',
      'Estadísticas por tipo',
    ];
    expect(etiquetas(['Estadistica'])).toEqual(esperado);
    expect(etiquetas(['Estadistica2'])).toEqual([
      'Inicio',
      'Padrón de obligados',
      'Detección de omisos',
      'Estadísticas por tipo',
    ]);
  });

  it('Consulta ve las cinco pantallas de Reportes', () => {
    const reportes = menuParaRoles(['Consulta']).find((e) => e.etiqueta === 'Reportes');
    expect(esGrupo(reportes!) && reportes.hijos.map((h) => h.ruta)).toEqual([
      '/reportes/general',
      '/reportes/no-obligados',
      '/reportes/situacion-padron',
      '/reportes/situacion-servidor',
      '/reportes/situacion-dependencia',
    ]);
  });

  it('sin roles no hay menú', () => {
    expect(menuParaRoles(null)).toEqual([]);
    expect(menuParaRoles([])).toEqual([]);
  });

  it('aplanarMenu conserva el grupo de cada destino', () => {
    const planas = aplanarMenu(menuParaRoles(['Administrador']));
    expect(planas[0].ruta).toBe('/home');
    expect(planas[0].grupo).toBeNull();
    expect(planas.find((h) => h.ruta === '/padron/carga-registros')?.grupo).toBe(
      'Padrón de obligados',
    );
  });
});

describe('rutaActiva', () => {
  const hojas = aplanarMenu(menuParaRoles(['Administrador']));

  it('elige la ruta más específica', () => {
    expect(rutaActiva('/deteccion/omisos', hojas)).toBe('/deteccion/omisos');
    expect(rutaActiva('/reportes/general', hojas)).toBe('/reportes/general');
    expect(rutaActiva('/padron/servidores/12/movimientos', hojas)).toBe('/padron/servidores');
    expect(rutaActiva('/padron/servidores/12/movimientos?x=1', hojas)).toBe('/padron/servidores');
  });

  it('no coincide por prefijo parcial', () => {
    expect(rutaActiva('/serviciosx', hojas)).toBeNull();
  });
});

describe('nombres cortos del menú colapsado', () => {
  it('las entradas sin grupo traen nombre corto de una palabra', () => {
    const hojas = MENU.filter((e) => !esGrupo(e));
    const cortos = Object.fromEntries(hojas.map((h) => [h.etiqueta, h.corto]));
    expect(cortos['Estadísticas por tipo']).toBe('Estadísticas');
    expect(cortos['Notificaciones']).toBe('Notificaciones');
    expect(cortos['Inicio']).toBe('Inicio');
  });

  it('todos los grupos tienen nombre corto y el buscador conserva la etiqueta completa', () => {
    expect(MENU.filter(esGrupo).every((g) => !!g.corto)).toBe(true);
    const planas = aplanarMenu(menuParaRoles(['Administrador']));
    expect(planas.map((h) => h.etiqueta)).toContain('Estadísticas por tipo');
  });
});
