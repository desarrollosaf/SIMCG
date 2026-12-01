import { Injectable, signal } from '@angular/core';

export type TipoConfirmacion = 'pregunta' | 'advertencia' | 'peligro' | 'exito' | 'info';

export interface OpcionesConfirmacion {
  titulo: string;
  mensaje: string;
  /** Línea secundaria opcional bajo el mensaje (p. ej. un nombre de archivo). */
  detalle?: string;
  textoConfirmar?: string;
  textoCancelar?: string;
  /** Texto del botón mientras corre `alConfirmar` (por omisión «Procesando…»). */
  textoProcesando?: string;
  /** Define icono y color. Por defecto 'pregunta' ('peligro' si `peligro` es true). */
  tipo?: TipoConfirmacion;
  /** Atajo de `tipo: 'peligro'` (botón rojo y foco inicial en Cancelar). */
  peligro?: boolean;
  /**
   * Acción asíncrona que se ejecuta al confirmar. El modal se queda abierto en estado
   * "Procesando…" (botones deshabilitados) hasta que termina. Si tiene éxito, `confirmar()`
   * resuelve true; si falla, el modal se cierra y `confirmar()` RECHAZA con el error, para que
   * quien llama muestre su toast de error.
   */
  alConfirmar?: () => Promise<unknown>;
}

export interface SolicitudConfirmacion extends OpcionesConfirmacion {
  /** Tipo efectivo ya resuelto. */
  tipoEfectivo: TipoConfirmacion;
  procesando: ReturnType<typeof signal<boolean>>;
  responder: (valor: boolean) => void;
  /** Lo invoca el botón de confirmar: corre `alConfirmar` (si hay) y cierra. */
  confirmar: () => Promise<void>;
}

/** Diálogo de confirmación único del sistema: se muestra en `<app-confirmacion-host>`. */
@Injectable({ providedIn: 'root' })
export class ConfirmacionService {
  readonly actual = signal<SolicitudConfirmacion | null>(null);

  /** Resuelve true al confirmar y false al cancelar o cerrar; rechaza si `alConfirmar` falla. */
  confirmar(opciones: OpcionesConfirmacion): Promise<boolean> {
    // Una confirmación nueva descarta la anterior pendiente.
    this.actual()?.responder(false);

    return new Promise<boolean>((resolver, rechazar) => {
      const procesando = signal(false);
      const cerrar = () => {
        if (this.actual() === solicitud) this.actual.set(null);
      };
      const solicitud: SolicitudConfirmacion = {
        ...opciones,
        tipoEfectivo: opciones.tipo ?? (opciones.peligro ? 'peligro' : 'pregunta'),
        procesando,
        responder: (valor) => {
          if (procesando()) return;
          cerrar();
          resolver(valor);
        },
        confirmar: async () => {
          if (procesando()) return;
          if (!opciones.alConfirmar) {
            cerrar();
            resolver(true);
            return;
          }
          procesando.set(true);
          try {
            await opciones.alConfirmar();
            procesando.set(false);
            cerrar();
            resolver(true);
          } catch (error) {
            procesando.set(false);
            cerrar();
            rechazar(error);
          }
        },
      };
      this.actual.set(solicitud);
    });
  }
}
