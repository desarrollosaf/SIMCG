/** Colores de una gráfica; salen de las variables CSS del tema (styles.scss). */
export interface Paleta {
  texto: string;
  suave: string;
  borde: string;
  fondo: string;
  /** Series, en orden. */
  series: [string, string];
}

/** Paleta fija del tema claro: así salen las imágenes exportadas aunque la pantalla esté en oscuro. */
export const PALETA_CLARA: Paleta = {
  texto: '#2f2f32',
  suave: '#767679',
  borde: '#ececee',
  fondo: '#ffffff',
  series: ['#79b037', '#960048'],
};

function variable(estilo: CSSStyleDeclaration, nombre: string, respaldo: string): string {
  return estilo.getPropertyValue(nombre).trim() || respaldo;
}

/** Lee la paleta del tema vigente (--ink, --muted, --border, --surface, --brand-green y --accent-text). */
export function paletaDelTema(elemento: Element): Paleta {
  const estilo = getComputedStyle(elemento);
  return {
    texto: variable(estilo, '--ink', PALETA_CLARA.texto),
    suave: variable(estilo, '--muted', PALETA_CLARA.suave),
    borde: variable(estilo, '--border', PALETA_CLARA.borde),
    fondo: variable(estilo, '--surface', PALETA_CLARA.fondo),
    series: [
      variable(estilo, '--brand-green', PALETA_CLARA.series[0]),
      variable(estilo, '--accent-text', PALETA_CLARA.series[1]),
    ],
  };
}
