import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  forwardRef,
  inject,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import {
  enmascararFecha,
  formatearFechaEscrita,
  parsearFechaEscrita,
  parsearRangoEscrito,
} from '../fecha/parsear-fecha-escrita';
import { CalendarioMes, aIso, hoyIso, largo, partes } from './calendario-mes';

export { aIso, hoyIso };

/** Valor del control: fechas locales «AAAA-MM-DD» o null si no hay. */
export interface ValorRangoFechas {
  inicio: string | null;
  fin: string | null;
}

let siguienteId = 0;

/**
 * Selector de intervalo de fechas en un solo campo: texto «dd-mm-aaaa - dd-mm-aaaa»
 * (se puede escribir) y un botón que abre dos calendarios lado a lado (Inicio y Término).
 *
 * - Al escribir pone los guiones solos y pasa a la segunda fecha al completar la primera
 *   (`180826111226` → `18-08-26 - 11-12-26`); también acepta `18/08/2026 - 11/12/2026`.
 *   Se aplica al salir del campo o con Enter, con las mismas reglas que el calendario;
 *   si no es válido se conserva el periodo anterior y se avisa bajo el campo.
 * - Se toca un día en cada calendario, en cualquier orden; eso solo cambia el borrador.
 *   «Aplicar» (con los dos días elegidos) fija el periodo, emite `rangoCambiado` y cierra;
 *   «Limpiar» borra el borrador sin cerrar. Escape o clic fuera descartan el borrador.
 * - Año y mes solo navegan; el día siempre lo elige la persona.
 * - La validación es por deshabilitado: nada antes del inicio en Término, nada
 *   después del término en Inicio, y sin futuros salvo `permitirFuturos`.
 * - Se usa con `[(inicio)]` / `[(fin)]` (signals) o con formularios reactivos (valor `ValorRangoFechas`).
 */
@Component({
  selector: 'app-rango-fechas',
  standalone: true,
  imports: [CalendarioMes],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './rango-fechas.html',
  styleUrl: './rango-fechas.scss',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => RangoFechas),
      multi: true,
    },
  ],
  host: {
    '(document:keydown.escape)': 'cerrarConEscape()',
    '(document:mousedown)': 'alClicGlobal($event)',
  },
})
export class RangoFechas implements ControlValueAccessor {
  private readonly raiz = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly disparador = viewChild<ElementRef<HTMLButtonElement>>('disparador');
  private readonly campo = viewChild<ElementRef<HTMLInputElement>>('campo');
  private readonly popover = viewChild<ElementRef<HTMLElement>>('popover');

  readonly etiqueta = input('Periodo');
  readonly requerido = input(true);
  readonly anioMinimo = input(2021);
  readonly permitirFuturos = input(false);
  /** Despliega los calendarios dentro del flujo (sin flotar), para contenedores con scroll como los modales. */
  readonly enLinea = input(false);

  /** Inicio y término aplicados («AAAA-MM-DD» o ''). Admiten `[(inicio)]` y `[(fin)]`. */
  readonly inicio = model('');
  readonly fin = model('');

  /** Se emite una sola vez al aplicar, con inicio y término juntos. */
  readonly rangoCambiado = output<ValorRangoFechas>();

  protected readonly idEtiqueta = `rango-fechas-etiqueta-${++siguienteId}`;
  protected readonly idError = `rango-fechas-error-${siguienteId}`;

  protected readonly abierto = signal(false);
  protected readonly deshabilitado = signal(false);
  protected readonly hoy = signal(hoyIso());
  protected readonly borradorInicio = signal<string | null>(null);
  protected readonly borradorFin = signal<string | null>(null);
  protected readonly mesInicialInicio = signal(hoyIso());
  protected readonly mesInicialFin = signal(hoyIso());
  protected readonly desplazamiento = signal(0);

  protected readonly textoCampo = computed(() =>
    this.inicio() && this.fin()
      ? `${formatearFechaEscrita(this.inicio())} - ${formatearFechaEscrita(this.fin())}`
      : '',
  );
  /** Texto del campo: lo escrito por la persona o el periodo aplicado. */
  protected readonly texto = signal('');
  /** Aviso bajo el campo cuando lo escrito no se pudo aplicar. */
  protected readonly errorTexto = signal('');

  protected readonly anioMaximo = computed(() => {
    const anioHoy = partes(this.hoy())[0];
    return this.permitirFuturos() ? anioHoy + 5 : anioHoy;
  });
  /** Última fecha elegible. */
  private readonly maximo = computed(() =>
    this.permitirFuturos() ? aIso(this.anioMaximo(), 11, 31) : this.hoy(),
  );
  private readonly minimo = computed(() => aIso(this.anioMinimo(), 0, 1));

  /** Inicio: nada posterior al término elegido. */
  protected readonly maximoInicio = computed(() => this.borradorFin() ?? this.maximo());
  /** Término: nada anterior al inicio elegido. */
  protected readonly minimoFin = computed(() => this.borradorInicio() ?? this.minimo());
  protected readonly minimoInicio = this.minimo;
  protected readonly maximoFin = this.maximo;

  /** Aviso para lectores de pantalla (siempre oculto a la vista). */
  protected readonly estado = computed(() => {
    const ini = this.borradorInicio();
    const fin = this.borradorFin();
    if (ini && fin) return `Del ${largo(ini)} al ${largo(fin)}. Pulsa Aplicar para confirmar.`;
    if (ini) return `Inicio: ${largo(ini)}. Falta elegir el día de término.`;
    if (fin) return `Término: ${largo(fin)}. Falta elegir el día de inicio.`;
    return '';
  });

  /** «Aplicar» exige los dos días; sin periodo obligatorio, también vale dejar ambos vacíos. */
  protected readonly puedeAplicar = computed(() => {
    const ini = this.borradorInicio();
    const fin = this.borradorFin();
    if (ini && fin) return true;
    return !this.requerido() && !ini && !fin;
  });

  constructor() {
    // El texto siempre refleja el periodo aplicado (calendario, formulario o modelos).
    effect(() => {
      this.texto.set(this.textoCampo());
      this.errorTexto.set('');
    });
  }

  private alCambiar: (valor: ValorRangoFechas) => void = () => undefined;
  private alTocar: () => void = () => undefined;

  // --- ControlValueAccessor ---
  writeValue(valor: ValorRangoFechas | null): void {
    this.inicio.set(valor?.inicio ?? '');
    this.fin.set(valor?.fin ?? '');
  }
  registerOnChange(fn: (valor: ValorRangoFechas) => void): void {
    this.alCambiar = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.alTocar = fn;
  }
  setDisabledState(deshabilitado: boolean): void {
    this.deshabilitado.set(deshabilitado);
    if (deshabilitado) this.abierto.set(false);
  }

  // --- Escritura a mano ---
  protected alEscribir(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const borrando = ((evento as InputEvent).inputType ?? '').startsWith('delete');
    const enmascarado = enmascararFecha(campo.value, { rango: true, borrando });
    campo.value = enmascarado;
    campo.setSelectionRange(enmascarado.length, enmascarado.length);
    this.texto.set(enmascarado);
    this.errorTexto.set('');
    if (this.abierto()) this.marcarEnCalendario(enmascarado);
  }

  /** Con el calendario abierto, marca en él cada fecha escrita en cuanto está completa. */
  private marcarEnCalendario(texto: string): void {
    const [primera, segunda] = texto.split(/\s+-\s*/);
    const ini = parsearFechaEscrita(primera);
    const fin = segunda ? parsearFechaEscrita(segunda) : null;
    if (ini) {
      this.borradorInicio.set(ini);
      this.mesInicialInicio.set(ini);
    }
    if (fin) {
      this.borradorFin.set(fin);
      this.mesInicialFin.set(fin);
    }
  }

  protected alPulsarEnter(evento: Event): void {
    evento.preventDefault();
    this.confirmarTexto();
  }

  protected alSalirDelCampo(): void {
    this.confirmarTexto();
    this.alTocar();
  }

  /** Aplica lo escrito si es válido; si no, conserva el periodo anterior y avisa. */
  private confirmarTexto(): void {
    const escrito = this.texto().trim();
    if (!escrito) {
      this.errorTexto.set('');
      if (this.requerido() || !this.inicio()) this.texto.set(this.textoCampo());
      else this.vaciar();
      return;
    }
    const par = parsearRangoEscrito(escrito);
    if (!par) {
      this.errorTexto.set('Periodo no válido: usa dd-mm-aa - dd-mm-aa');
      return;
    }
    const hoy = hoyIso();
    this.hoy.set(hoy);
    if (par.fin < par.inicio) {
      this.errorTexto.set('El término no puede ser antes del inicio');
      return;
    }
    if (par.inicio < this.minimo() || par.fin < this.minimo()) {
      this.errorTexto.set(`Las fechas no pueden ser anteriores a ${this.anioMinimo()}`);
      return;
    }
    if (par.inicio > this.maximo() || par.fin > this.maximo()) {
      this.errorTexto.set(
        this.permitirFuturos()
          ? 'La fecha está fuera del rango permitido'
          : 'No se permiten fechas futuras',
      );
      return;
    }
    this.errorTexto.set('');
    this.texto.set(`${formatearFechaEscrita(par.inicio)} - ${formatearFechaEscrita(par.fin)}`);
    if (par.inicio !== this.inicio() || par.fin !== this.fin()) {
      this.confirmar(par.inicio, par.fin, false);
    }
  }

  // --- Apertura y cierre ---
  /** Clic en el texto: abre el calendario y deja seguir escribiendo. */
  protected abrirDesdeCampo(): void {
    if (!this.abierto()) this.abrir();
  }

  protected alternar(): void {
    if (this.abierto()) this.cerrar(false);
    else this.abrir();
  }

  private abrir(): void {
    if (this.deshabilitado()) return;
    const hoy = hoyIso();
    this.hoy.set(hoy);
    this.errorTexto.set('');
    this.borradorInicio.set(this.inicio() || null);
    this.borradorFin.set(this.fin() || null);
    // Inicio: mes del inicio actual o, sin él, el mes anterior al actual. Término: su mes o el actual.
    const [a, m] = partes(hoy);
    const anterior = new Date(a, m - 1, 1);
    this.mesInicialInicio.set(
      this.inicio() || aIso(anterior.getFullYear(), anterior.getMonth(), 1),
    );
    this.mesInicialFin.set(this.fin() || hoy);
    this.desplazamiento.set(0);
    this.abierto.set(true);
    afterNextRender(() => this.mantenerEnPantalla(), { injector: this.injector });
  }

  private cerrar(devolverFoco: boolean): void {
    this.abierto.set(false);
    this.alTocar();
    if (devolverFoco) this.disparador()?.nativeElement.focus();
  }

  protected cerrarConEscape(): void {
    if (this.abierto()) this.cerrar(true);
  }

  protected alClicGlobal(evento: MouseEvent): void {
    if (this.abierto() && !this.raiz.nativeElement.contains(evento.target as Node)) {
      this.cerrar(false);
    }
  }

  /** Corre el popover a la izquierda si se saldría de la pantalla (celulares). */
  private mantenerEnPantalla(): void {
    const el = this.popover()?.nativeElement;
    if (!el || this.enLinea()) return;
    const caja = el.getBoundingClientRect();
    const ancho = document.documentElement.clientWidth;
    const exceso = caja.right - (ancho - 8);
    if (exceso > 0) this.desplazamiento.set(-Math.min(exceso, Math.max(caja.left - 8, 0)));
  }

  private confirmar(ini: string, fin: string, cerrarPopover = true): void {
    this.inicio.set(ini);
    this.fin.set(fin);
    const valor = { inicio: ini || null, fin: fin || null };
    this.alCambiar(valor);
    this.rangoCambiado.emit(valor);
    if (cerrarPopover) this.cerrar(true);
  }

  /** Deja el periodo vacío y avisa, sin mover el foco. */
  private vaciar(): void {
    this.inicio.set('');
    this.fin.set('');
    const valor = { inicio: null, fin: null };
    this.alCambiar(valor);
    this.alTocar();
    this.rangoCambiado.emit(valor);
  }

  /** Quita el periodo (solo cuando el campo no es obligatorio). */
  protected quitar(): void {
    if (this.requerido() || this.deshabilitado()) return;
    this.abierto.set(false);
    this.vaciar();
    this.campo()?.nativeElement.focus();
  }

  // --- Elección ---
  protected elegirDia(cual: 'ini' | 'fin', iso: string): void {
    if (cual === 'ini') this.borradorInicio.set(iso);
    else this.borradorFin.set(iso);
  }

  /** Borra el borrador de ambos calendarios sin cerrar ni aplicar. */
  protected limpiar(): void {
    this.borradorInicio.set(null);
    this.borradorFin.set(null);
  }

  /** Aplica el borrador: periodo completo, o vacío si el campo es opcional. */
  protected aplicar(): void {
    const ini = this.borradorInicio();
    const fin = this.borradorFin();
    if (ini && fin) this.confirmar(ini, fin);
    else if (!ini && !fin) this.quitar();
  }
}
