/**
 * Diccionario de campos de la bitácora: nombre de columna (como lo guarda la
 * tabla audits) -> etiqueta legible, y la traducción de sus valores
 * (Sí/No, nombres de catálogo, fechas dd/mm/aaaa).
 */
export const ETIQUETAS_CAMPOS: Record<string, string> = {
  // Servidores públicos
  nombre: 'Nombre',
  primer_apellido: 'Primer apellido',
  segundo_apellido: 'Segundo apellido',
  curp: 'CURP',
  rfc: 'RFC',
  homoclave: 'Homoclave',
  fecha_inicio: 'Fecha de inicio',
  cargo: 'Cargo',
  nivel_cargo: 'Nivel del cargo',
  cve_issemym: 'Clave ISSEMyM',
  tipo_dependencia: 'Dependencia',
  tipo_direccion: 'Dirección',
  tipo_departamento: 'Departamento',
  honorarios: 'Honorarios',
  presenta_version_larga: 'Presenta versión larga',
  registro: 'Registro',
  verificacion: 'Verificación',
  c_personal: 'Correo de Declaranet',
  // Declaraciones
  servidor_publico_id: 'Servidor público',
  tipo_movimiento_id: 'Tipo de movimiento',
  fecha_declaracion: 'Fecha de la declaración',
  fecha_envio: 'Fecha de envío',
  fecha_envio_aclaracion: 'Fecha de envío de la aclaración',
  estatus_declaracion_id: 'Estatus',
  obligado: 'Obligado a declarar',
  motivo_no_obligado_id: 'Motivo de no obligación',
  correo_institucional: 'Correo institucional',
  correo_personal: 'Correo personal',
  telefono_casa: 'Teléfono de casa',
  telefono_personal: 'Teléfono personal',
  situacion_personal_id: 'Situación personal',
  regimen_matrimonial_id: 'Régimen matrimonial (clave)',
  regimen_matrimonial: 'Régimen matrimonial',
  regimen_especificar: 'Régimen matrimonial (especificación)',
  pais_id: 'País (clave)',
  nacionalidad: 'Nacionalidad',
  nacionalidad_id: 'Nacionalidad (clave)',
  observaciones: 'Observaciones',
};

/** Campos que no aportan nada a quien lee la bitácora. */
export const CAMPOS_OCULTOS = new Set(['id']);
/** Campos que, al dar de alta un registro, solo repiten el contexto. */
export const CAMPOS_OCULTOS_EN_ALTA = new Set(['id', 'servidor_publico_id']);

export type CatalogoClave =
  | 'dependencia'
  | 'direccion'
  | 'departamento'
  | 'tipoMovimiento'
  | 'estatus'
  | 'motivo';

/** Campos cuyo valor es el id de un catálogo. */
export const CAMPOS_CATALOGO: Record<string, CatalogoClave> = {
  tipo_dependencia: 'dependencia',
  tipo_direccion: 'direccion',
  tipo_departamento: 'departamento',
  tipo_movimiento_id: 'tipoMovimiento',
  estatus_declaracion_id: 'estatus',
  motivo_no_obligado_id: 'motivo',
};

const CAMPOS_SI_NO = new Set([
  'obligado',
  'presenta_version_larga',
  'registro',
  'verificacion',
]);
// En la tabla respuestas: 1 = Sí, 2 = No.
const CAMPOS_RESPUESTA = new Set(['honorarios']);
const CAMPOS_FECHA = new Set([
  'fecha_inicio',
  'fecha_declaracion',
  'fecha_envio',
  'fecha_envio_aclaracion',
]);

export type Catalogos = Record<CatalogoClave, Map<number, string>>;

export const catalogosVacios = (): Catalogos => ({
  dependencia: new Map(),
  direccion: new Map(),
  departamento: new Map(),
  tipoMovimiento: new Map(),
  estatus: new Map(),
  motivo: new Map(),
});

export const SIN_DATO = 'Sin dato';

/** Etiqueta del campo; si no está en el diccionario se arma desde su nombre de columna. */
export function etiquetaCampo(campo: string): string {
  const conocida = ETIQUETAS_CAMPOS[campo];
  if (conocida) return conocida;
  const texto = campo.replace(/_id$/, '').replace(/_/g, ' ').trim();
  return texto ? texto.charAt(0).toUpperCase() + texto.slice(1) : campo;
}

export const esVacio = (valor: unknown): boolean =>
  valor === null || valor === undefined || valor === '' || valor === '[]';

const aTexto = (valor: unknown): string =>
  typeof valor === 'object' && valor !== null
    ? JSON.stringify(valor)
    : String(valor).trim();

/** «2026-11-01» -> «01/11/2026»; otro texto se devuelve igual. */
export function fechaDdMmAaaa(valor: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(valor);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : valor;
}

/** Valor legible de un campo: Sí/No, nombre de catálogo, fecha dd/mm/aaaa o el texto limpio. */
export function traducirValor(
  campo: string,
  valor: unknown,
  catalogos: Catalogos,
): string {
  if (esVacio(valor)) return SIN_DATO;
  const texto = aTexto(valor);

  if (CAMPOS_SI_NO.has(campo)) {
    if (texto === '1' || texto === 'true') return 'Sí';
    if (texto === '0' || texto === 'false') return 'No';
  }
  if (CAMPOS_RESPUESTA.has(campo)) {
    if (texto === '1') return 'Sí';
    if (texto === '2') return 'No';
  }
  const catalogo = CAMPOS_CATALOGO[campo];
  if (catalogo) {
    const nombre = catalogos[catalogo].get(Number(texto));
    return nombre ?? `Clave ${texto}`;
  }
  if (CAMPOS_FECHA.has(campo)) return fechaDdMmAaaa(texto);
  return texto;
}

/** Ids de cada catálogo que mencionan unos valores, para consultarlos de una vez. */
export function idsDeCatalogo(
  valores: Record<string, unknown>[],
): Record<CatalogoClave, number[]> {
  const ids: Record<CatalogoClave, Set<number>> = {
    dependencia: new Set(),
    direccion: new Set(),
    departamento: new Set(),
    tipoMovimiento: new Set(),
    estatus: new Set(),
    motivo: new Set(),
  };
  for (const conjunto of valores) {
    for (const [campo, valor] of Object.entries(conjunto)) {
      const catalogo = CAMPOS_CATALOGO[campo];
      if (!catalogo || esVacio(valor)) continue;
      const id = Number(valor);
      if (Number.isInteger(id) && id > 0) ids[catalogo].add(id);
    }
  }
  return {
    dependencia: [...ids.dependencia],
    direccion: [...ids.direccion],
    departamento: [...ids.departamento],
    tipoMovimiento: [...ids.tipoMovimiento],
    estatus: [...ids.estatus],
    motivo: [...ids.motivo],
  };
}
