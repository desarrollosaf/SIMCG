import { esIpOCidr } from './ip-valida';

describe('esIpOCidr', () => {
  it.each(['187.190.144.83', '10.0.0.0/8', '192.168.1.0/24', ' 1.1.1.1 ', '0.0.0.0/0'])(
    'acepta %s',
    (valor) => expect(esIpOCidr(valor)).toBe(true),
  );

  it.each(['', 'hola', '256.1.1.1', '1.2.3', '1.2.3.4/33', '1.2.3.4/', '1.2.3.4/8/8', '::1'])(
    'rechaza «%s»',
    (valor) => expect(esIpOCidr(valor)).toBe(false),
  );
});
