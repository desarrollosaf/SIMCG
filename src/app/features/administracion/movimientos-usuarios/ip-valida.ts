/** IPv4 exacta («187.190.1.10») o rango CIDR («10.0.0.0/8»); misma regla que el servidor. */
export function esIpOCidr(valor: string): boolean {
  const [ip, prefijo, ...resto] = valor.trim().split('/');
  if (resto.length) return false;
  const partes = ip.split('.');
  if (partes.length !== 4) return false;
  const octetosValidos = partes.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255);
  if (!octetosValidos) return false;
  if (prefijo === undefined) return true;
  return /^\d{1,2}$/.test(prefijo) && Number(prefijo) <= 32;
}
