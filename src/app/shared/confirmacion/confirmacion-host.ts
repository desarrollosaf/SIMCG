import { ChangeDetectionStrategy, Component, ViewEncapsulation, inject } from '@angular/core';
import { Icono, NombreIcono } from '../icono/icono';
import { Modal } from '../modal/modal';
import { ConfirmacionService, TipoConfirmacion } from './confirmacion.service';

const ICONOS: Record<TipoConfirmacion, NombreIcono> = {
  pregunta: 'ayuda',
  advertencia: 'alerta',
  peligro: 'basura',
  exito: 'check',
  info: 'ayuda',
};

/** Se monta una sola vez (app.html) y muestra la confirmación pendiente del servicio. */
@Component({
  selector: 'app-confirmacion-host',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [Modal, Icono],
  template: `
    @if (servicio.actual(); as solicitud) {
      <app-modal
        class="confirmacion"
        tamano="sm"
        [titulo]="solicitud.titulo"
        [bloqueado]="solicitud.procesando()"
        (cerrar)="solicitud.responder(false)"
      >
        <div class="aviso" [attr.data-tipo]="solicitud.tipoEfectivo">
          <span class="aviso__icono" aria-hidden="true">
            <app-icono [nombre]="icono(solicitud.tipoEfectivo)" />
          </span>
          <p class="aviso__titulo" aria-hidden="true">{{ solicitud.titulo }}</p>
          <p class="aviso__mensaje">{{ solicitud.mensaje }}</p>
          @if (solicitud.detalle) {
            <p class="aviso__detalle">{{ solicitud.detalle }}</p>
          }
        </div>
        <div modal-pie>
          <button
            type="button"
            class="btn btn--outline"
            [disabled]="solicitud.procesando()"
            [attr.cdk-focus-initial]="solicitud.tipoEfectivo === 'peligro' ? '' : null"
            (click)="solicitud.responder(false)"
          >
            {{ solicitud.textoCancelar ?? 'Cancelar' }}
          </button>
          <button
            type="button"
            class="btn"
            [class.btn--peligro]="solicitud.tipoEfectivo === 'peligro'"
            [class.btn--primary]="solicitud.tipoEfectivo !== 'peligro'"
            [disabled]="solicitud.procesando()"
            [attr.cdk-focus-initial]="solicitud.tipoEfectivo === 'peligro' ? null : ''"
            (click)="solicitud.confirmar()"
          >
            @if (solicitud.procesando()) {
              <span class="spinner" aria-hidden="true"></span>
              {{ solicitud.textoProcesando ?? 'Procesando…' }}
            } @else {
              {{ solicitud.textoConfirmar ?? 'Aceptar' }}
            }
          </button>
        </div>
      </app-modal>
    }
  `,
  styles: `
    /* El título accesible lo da el encabezado de app-modal (oculto); el visible va en .aviso. */
    app-modal.confirmacion {
      .modal__encabezado {
        position: absolute;
        top: 0.6rem;
        right: 0.6rem;
        padding: 0;
        border: none;
        z-index: 1;
      }
      .modal__titulos {
        position: absolute;
        width: 1px;
        height: 1px;
        overflow: hidden;
        clip-path: inset(50%);
        white-space: nowrap;
      }
      .modal__cuerpo {
        padding: 2rem 1.5rem 1rem;
      }
      .modal__pie {
        justify-content: center;
        padding: 0.5rem 1.5rem 1.5rem;
        border-top: none;
      }
      .modal__pie > [modal-pie] {
        justify-content: center;
        flex-wrap: wrap;
      }
      .modal__pie .btn {
        min-width: 7.5rem;
        height: 38px;
      }
    }

    .aviso {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.5rem;
      text-align: center;
      --tono: var(--brand-primary);
      --tono-fondo: var(--brand-primary-soft);

      &[data-tipo='advertencia'] {
        --tono-fondo: var(--info-bg);
      }
      &[data-tipo='peligro'] {
        --tono: var(--brand-danger);
        --tono-fondo: var(--danger-soft);
      }
      &[data-tipo='exito'] {
        --tono: var(--success-strong);
        --tono-fondo: var(--success-soft);
      }
      &[data-tipo='info'] {
        --tono: var(--muted);
        --tono-fondo: var(--surface-2);
      }
    }

    .aviso__icono {
      display: grid;
      place-items: center;
      width: 60px;
      height: 60px;
      margin-bottom: 0.6rem;
      border-radius: 50%;
      color: var(--tono);
      background: var(--tono-fondo);
      box-shadow: 0 0 0 6px color-mix(in srgb, var(--tono) 12%, transparent);

      app-icono {
        width: 28px;
        height: 28px;
      }
    }

    .aviso__titulo {
      margin: 0;
      font-size: 1.25rem;
      font-weight: 600;
      line-height: 1.3;
      color: var(--ink);
      overflow-wrap: anywhere;
    }

    .aviso__mensaje {
      margin: 0;
      font-size: 0.92rem;
      line-height: 1.5;
      color: var(--brand-muted);
    }

    .aviso__detalle {
      margin: 0;
      font-size: 0.82rem;
      line-height: 1.4;
      color: var(--muted);
      overflow-wrap: anywhere;
    }
  `,
})
export class ConfirmacionHost {
  protected readonly servicio = inject(ConfirmacionService);

  protected icono(tipo: TipoConfirmacion): NombreIcono {
    return ICONOS[tipo];
  }
}
