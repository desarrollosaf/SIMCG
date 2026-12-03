import { esIpOCidr, ipv4ANumero, listaDeIps, resolverLugar } from './lugar';

describe('listaDeIps', () => {
  it('separa por coma y recorta espacios', () => {
    expect(listaDeIps(' 1.1.1.1 , 2.2.2.2,,')).toEqual(['1.1.1.1', '2.2.2.2']);
  });
  it('vacío o ausente es lista vacía', () => {
    expect(listaDeIps('')).toEqual([]);
    expect(listaDeIps(undefined)).toEqual([]);
  });
});

describe('validación de IP y CIDR', () => {
  it('acepta IPv4 y rangos válidos', () => {
    expect(esIpOCidr('187.190.144.83')).toBe(true);
    expect(esIpOCidr('10.0.0.0/8')).toBe(true);
    expect(esIpOCidr('192.168.1.0/24')).toBe(true);
    expect(esIpOCidr('0.0.0.0/0')).toBe(true);
  });
  it('rechaza lo que no es IPv4 o CIDR', () => {
    expect(esIpOCidr('256.1.1.1')).toBe(false);
    expect(esIpOCidr('1.2.3')).toBe(false);
    expect(esIpOCidr('1.2.3.4/33')).toBe(false);
    expect(esIpOCidr('1.2.3.4/')).toBe(false);
    expect(esIpOCidr('1.2.3.4/8/8')).toBe(false);
    expect(esIpOCidr('abc')).toBe(false);
    expect(esIpOCidr('::1')).toBe(false);
  });
  it('convierte IPv4 a número', () => {
    expect(ipv4ANumero('0.0.0.1')).toBe(1);
    expect(ipv4ANumero('255.255.255.255')).toBe(4294967295);
    expect(ipv4ANumero('1.2.3')).toBeNull();
  });
});

describe('resolverLugar', () => {
  const catalogo = [
    { nombre: 'SAF', ipORango: '1.1.1.1' },
    { nombre: 'Contraloría', ipORango: '3.3.3.3' },
    { nombre: 'Sede', ipORango: '20.20.0.0/16' },
    { nombre: 'Piso 2', ipORango: '20.20.5.0/24' },
    { nombre: 'Oficina', ipORango: '192.168.5.0/24' },
  ];

  it('IP exacta del catálogo', () => {
    expect(resolverLugar('1.1.1.1', catalogo)).toBe('SAF');
    expect(resolverLugar('3.3.3.3', catalogo)).toBe('Contraloría');
  });
  it('usa el CIDR más específico', () => {
    expect(resolverLugar('20.20.9.9', catalogo)).toBe('Sede');
    expect(resolverLugar('20.20.5.9', catalogo)).toBe('Piso 2');
  });
  it('el catálogo gana sobre las redes privadas', () => {
    expect(resolverLugar('192.168.5.7', catalogo)).toBe('Oficina');
  });
  it('redes privadas fuera del catálogo son red interna', () => {
    expect(resolverLugar('192.168.9.9', catalogo)).toBe('Red interna');
    expect(resolverLugar('10.4.4.4', [])).toBe('Red interna');
    expect(resolverLugar('172.16.0.1', [])).toBe('Red interna');
    expect(resolverLugar('172.31.255.255', [])).toBe('Red interna');
    expect(resolverLugar('172.32.0.1', [])).toBe('Desconocido');
  });
  it('lo demás o sin IP es desconocido', () => {
    expect(resolverLugar('9.9.9.9', catalogo)).toBe('Desconocido');
    expect(resolverLugar(null, catalogo)).toBe('Desconocido');
    expect(resolverLugar('no-es-ip', catalogo)).toBe('Desconocido');
  });
});
