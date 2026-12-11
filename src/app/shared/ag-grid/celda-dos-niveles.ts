import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ICellRendererAngularComp } from 'ag-grid-angular';
import { ICellRendererParams } from 'ag-grid-community';
import { AvatarIniciales } from './avatar-iniciales';

export interface CeldaDosNivelesParams<T = unknown> extends ICellRendererParams<T> {
  /** Texto principal (negritas). */
  principal: (fila: T) => string | null | undefined;
  /** Texto secundario, más chico y atenuado, debajo del principal. */
  secundario?: (fila: T) => string | null | undefined;
  /** Muestra un avatar con las iniciales del texto principal. */
  avatar?: boolean;
  /** Iniciales del avatar (nombre + primer apellido); si falta, se derivan del texto principal. */
  iniciales?: (fila: T) => string;
  /** Texto completo al pasar el cursor sobre el principal (si no, el propio principal). */
  ayuda?: (fila: T) => string | null | undefined;
  /** Los dos niveles con el mismo estilo (dos datos del mismo peso, p. ej. dos oficios). */
  mismoEstilo?: boolean;
  /** Secundario en tipografía monoespaciada (CURP, folios…). */
  monoSecundario?: boolean;
  /** Muestra todo el texto en varias líneas, sin recortar (usar con autoHeight en la columna). */
  completo?: boolean;
  /** Los dos niveles al centro de la columna. */
  centrado?: boolean;
}

interface Contenido {
  principal: string;
  secundario: string;
  ayuda: string;
  iniciales: string | null;
}

/** Celda de dos niveles (principal + secundario) para tablas sin scroll horizontal. */
@Component({
  selector: 'app-celda-dos-niveles',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AvatarIniciales],
  host: { '[class.centrado]': 'centrado()' },
  template: `
    @if (avatar()) {
      <app-avatar-iniciales [nombre]="contenido().principal" [iniciales]="contenido().iniciales" />
    }
    <div class="textos" [class.completo]="completo()">
      <span class="principal" [title]="contenido().ayuda || contenido().principal">{{
        contenido().principal
      }}</span>
      @if (contenido().secundario) {
        <span
          class="secundario"
          [class.mono]="mono()"
          [class.igual]="igual()"
          [title]="contenido().secundario"
          >{{ contenido().secundario }}</span
        >
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 0.65rem;
      min-height: 100%;
      min-width: 0;
      width: 100%;
      overflow: hidden;
      padding: 8px 0;
    }

    :host(.centrado) {
      justify-content: center;
      text-align: center;
    }

    .textos {
      display: flex;
      flex-direction: column;
      justify-content: center;
      min-width: 0;
      line-height: 1.25;
    }

    /* Regla del sistema: ningún texto de tabla se corta con «…»; cada nivel
       envuelve en las líneas que necesite y la fila crece (autoHeight). */
    .principal,
    .secundario {
      display: block;
      white-space: normal;
      overflow-wrap: break-word;
    }

    .principal {
      font-weight: 600;
      color: var(--ink);
    }

    /* Respeta saltos de línea propios del texto (p. ej. listas atributo: valor). */
    .completo .principal,
    .completo .secundario {
      white-space: pre-line;
      overflow-wrap: anywhere;
    }

    .secundario {
      font-size: 0.78rem;
      color: var(--muted);
    }

    .secundario.igual {
      font-size: inherit;
      font-weight: 600;
      color: var(--ink);
    }

    .mono {
      font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace;
      font-size: 0.74rem;
      letter-spacing: 0.02em;
    }
  `,
})
export class CeldaDosNiveles<T = unknown> implements ICellRendererAngularComp {
  protected readonly contenido = signal<Contenido>({
    principal: '',
    secundario: '',
    ayuda: '',
    iniciales: null,
  });
  protected readonly avatar = signal(false);
  protected readonly mono = signal(false);
  protected readonly igual = signal(false);
  protected readonly completo = signal(false);
  protected readonly centrado = signal(false);

  agInit(params: CeldaDosNivelesParams<T>): void {
    this.refresh(params);
  }

  refresh(params: CeldaDosNivelesParams<T>): boolean {
    const fila = params.data;
    this.avatar.set(!!params.avatar);
    this.mono.set(!!params.monoSecundario);
    this.igual.set(!!params.mismoEstilo);
    this.completo.set(!!params.completo);
    this.centrado.set(!!params.centrado);
    this.contenido.set(
      fila
        ? {
            principal: params.principal(fila) ?? '',
            secundario: params.secundario?.(fila) ?? '',
            ayuda: params.ayuda?.(fila) ?? '',
            iniciales: params.iniciales?.(fila) ?? null,
          }
        : { principal: '', secundario: '', ayuda: '', iniciales: null },
    );
    return true;
  }
}
