import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { GenerandoService } from '../../core/services/generando.service';

/** Aviso fijo mientras se genera un PDF o un Excel. */
@Component({
  selector: 'app-generando-host',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div role="status">
      @if (generando.activo()) {
        <div class="aviso">
          <span class="giro" aria-hidden="true"></span>
          <span><strong>Generando archivo…</strong> Puede tardar unos segundos.</span>
        </div>
      }
    </div>
  `,
  styles: `
    .aviso {
      position: fixed;
      bottom: 1.5rem;
      left: 50%;
      z-index: 2000;
      display: flex;
      align-items: center;
      gap: 0.75rem;
      width: max-content;
      max-width: calc(100vw - 2rem);
      padding: 0.85rem 1.25rem;
      color: var(--ink);
      background: var(--surface);
      border: 1px solid var(--brand-border);
      border-radius: 12px;
      box-shadow: var(--shadow-pop);
      transform: translateX(-50%);
      pointer-events: none;
      animation: aparece 0.2s 0.3s both;
    }

    .giro {
      flex: none;
      width: 22px;
      height: 22px;
      border: 3px solid var(--brand-border);
      border-top-color: var(--primary);
      border-radius: 50%;
      animation: gira 0.8s linear infinite;
    }

    @keyframes aparece {
      from {
        opacity: 0;
      }
    }

    @keyframes gira {
      to {
        transform: rotate(360deg);
      }
    }
  `,
})
export class GenerandoHost {
  protected readonly generando = inject(GenerandoService);
}
