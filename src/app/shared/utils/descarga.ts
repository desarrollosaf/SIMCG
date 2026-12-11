import { HttpResponse } from '@angular/common/http';

/** Descarga un blob en el navegador usando una URL temporal que se revoca al terminar. */
export function descargarBlob(blob: Blob, nombre: string): void {
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  URL.revokeObjectURL(url);
}

/** Nombre de archivo del encabezado Content-Disposition, si viene. */
export function nombreDeContentDisposition(respuesta: HttpResponse<unknown>): string | null {
  const cabecera = respuesta.headers.get('Content-Disposition');
  if (!cabecera) return null;
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(cabecera);
  if (utf8) {
    try {
      return decodeURIComponent(utf8[1].trim());
    } catch {
      /* se intenta con el nombre simple */
    }
  }
  const simple = /filename="?([^";]+)"?/i.exec(cabecera);
  return simple ? simple[1].trim() : null;
}

/** Mensaje de error del backend (string o string[]), o null si no hay. */
export function mensajeDeError(err: { error?: { message?: unknown } }): string | null {
  const mensaje = err.error?.message;
  if (Array.isArray(mensaje)) return mensaje.join(' ');
  return typeof mensaje === 'string' ? mensaje : null;
}

/** True si la petición no llegó al servidor (sin red, servidor caído): status 0. */
export function esErrorDeRed(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { status?: unknown }).status === 0;
}

const ESTILO_VISOR = `
  html, body { margin: 0; height: 100%; background: #f4f6f5; }
  body { display: flex; flex-direction: column; font-family: 'Segoe UI', system-ui, sans-serif; }
  header { display: flex; align-items: center; gap: 10px; padding: 8px 16px; background: #fff; }
  header span { margin-right: auto; color: #4b4b4d; overflow-wrap: anywhere; }
  header a, header button { font: inherit; padding: 6px 16px; border-radius: 10px; cursor: pointer;
    border: 1px solid #960048; text-decoration: none; background: #fff; color: #960048; }
  header a { background: #960048; color: #fff; }
  iframe { flex: 1; width: 100%; border: 0; }
`;

/**
 * Abre un PDF en una pestaña nueva con su nombre. El visor del navegador guardaría un blob con
 * letras y números al azar, por eso la descarga va en un botón propio. Si el navegador bloquea
 * la pestaña o no muestra PDF (celulares), se descarga con su nombre.
 */
export function abrirPdf(blob: Blob, nombre: string): void {
  const ventana = navigator.pdfViewerEnabled === false ? null : window.open('', '_blank');
  if (!ventana) {
    descargarBlob(blob, nombre);
    return;
  }
  const url = URL.createObjectURL(blob);
  const doc = ventana.document;
  doc.title = nombre;
  doc.documentElement.lang = 'es';

  const estilo = doc.createElement('style');
  estilo.textContent = ESTILO_VISOR;
  doc.head.append(estilo);

  const barra = doc.createElement('header');
  const titulo = doc.createElement('span');
  titulo.textContent = nombre;
  const imprimir = doc.createElement('button');
  imprimir.type = 'button';
  imprimir.textContent = 'Imprimir';
  const descargar = doc.createElement('a');
  descargar.href = url;
  descargar.download = nombre;
  descargar.textContent = 'Descargar';
  barra.append(titulo, imprimir, descargar);

  const visor = doc.createElement('iframe');
  visor.src = `${url}#toolbar=0`;
  visor.title = nombre;
  imprimir.addEventListener('click', () => visor.contentWindow?.print());
  doc.body.append(barra, visor);

  // La URL vive mientras la pestaña esté abierta, para poder descargar en cualquier momento.
  const revision = setInterval(() => {
    if (!ventana.closed) return;
    clearInterval(revision);
    URL.revokeObjectURL(url);
  }, 5_000);
}

/** Texto seguro para nombre de archivo: sin diagonales ni símbolos. */
export function parteDeNombre(texto: string): string {
  return texto.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
}
