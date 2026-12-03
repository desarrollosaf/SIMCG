import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  forwardRef,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR, NgControl } from '@angular/forms';
import { CalendarioMes, aIso, corto, hoyIso, largo, partes } from '../rango-fechas/calendario-mes';

let siguienteId = 0;

/**
 * Selector de UNA fecha: botón que muestra «dd/mm/aaaa» y abre un calendario
 * (el mismo del selector de periodo) con «Limpiar» y «Aplicar».
 *
 * - Tocar un día solo cambia el borrador; «Aplicar» fija la fecha y cierra.
 *   Escape o clic fuera descartan el borrador.
 * - Año y mes solo navegan; el día siempre lo elige la persona.
 * - Los días fuera de `minimo`..`maximo` (y de `anioMinimo`, o futuros si no
 *   se permiten) quedan deshabilitados.
 * - Se usa con `[(valor)]` (signal) o con formularios reactivos (valor «AAAA-MM-DD» o null).
 */
@Component({
  selector: 'app-fecha',
  standalone: true,
  imports: [CalendarioMes],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './fecha.html',
  styleUrl: './fecha.scss',
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => Fecha),
      multi: true,
    },
  ],
  host: {
    '(document:keydown.escape)': 'cerrarConEscape()',
    '(document:mousedown)': 'alClicGlobal($event)',
  },
})
export class Fecha implements ControlValueAccessor {
  private readonly raiz = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly disparador = viewChild<ElementRef<HTMLButtonElement>>('disparador');
  private readonly popover = viewChild<ElementRef<HTMLElement>>('popover');

  readonly etiqueta = input('Fecha');
  readonly requerido = input(false);
  /** Primera fecha elegible («AAAA-MM-DD»). */
  readonly minimo = input<string | null>(null);
  /** Última fecha elegible («AAAA-MM-DD»). */
  readonly maximo = input<string | null>(null);
  readonly permitirFuturos = input(false);
  readonly anioMinimo = input(2000);
  /** Despliega el calendario dentro del flujo (sin flotar), para contenedores con scroll como los modales. */
  readonly enLinea = input(false);
  /** Id del botón (para pruebas o enlaces externos). */
  readonly idCampo = input<string | null>(null);
  /** Fuerza el estado de error (p. ej. tras intentar guardar). */
  readonly invalido = input(false);
  /** Deshabilita el campo cuando no se usa con formularios reactivos. */
  readonly deshabilitado = input(false);

  /** Fecha aplicada («AAAA-MM-DD») o null. Admite `[(valor)]`. */
  readonly valor = model<string | null>(null);

  protected readonly idEtiqueta = `fecha-etiqueta-${++siguienteId}`;
  protected readonly idTexto = `fecha-texto-${siguienteId}`;

  protected readonly abierto = signal(false);
  private readonly deshabilitadoForm = signal(false);
  protected readonly inactivo = computed(() => this.deshabilitado() || this.deshabilitadoForm());
  protected readonly hoy = signal(hoyIso());
  protected readonly borrador = signal<string | null>(null);
  protected readonly mesInicial = signal(hoyIso());
  protected readonly desplazamiento = signal(0);

  protected readonly textoCampo = computed(() => (this.valor() ? corto(this.valor()) : ''));

  protected readonly anioMaximo = computed(() => {
    const anioHoy = partes(this.hoy())[0];
    return this.permitirFuturos() ? anioHoy + 5 : anioHoy;
  });
  protected readonly minimoEfectivo = computed(() => {
    const piso = aIso(this.anioMinimo(), 0, 1);
    const m = this.minimo();
    return m && m > piso ? m : piso;
  });
  protected readonly maximoEfectivo = computed(() => {
    const techo = this.permitirFuturos() ? aIso(this.anioMaximo(), 11, 31) : this.hoy();
    const m = this.maximo();
    return m && m < techo ? m : techo;
  });

  protected readonly estado = computed(() => {
    const b = this.borrador();
    return b ? `Fecha: ${largo(b)}. Pulsa Aplicar para confirmar.` : '';
  });

  /** «Aplicar» exige un día; si el campo es opcional, también vale dejarlo vacío. */
  protected readonly puedeAplicar = computed(() => !!this.borrador() || !this.requerido());

  private alCambiar: (valor: string | null) => void = () => undefined;
  private alTocar: () => void = () => undefined;

  /** Error visible: lo fuerza quien lo usa o el control está inválido y tocado. */
  protected marcadoInvalido(): boolean {
    if (this.invalido()) return true;
    const control = this.injector.get(NgControl, null, { self: true, optional: true })?.control;
    return !!control && control.invalid && control.touched;
  }

  // --- ControlValueAccessor ---
  writeValue(valor: string | null): void {
    this.valor.set(valor || null);
  }
  registerOnChange(fn: (valor: string | null) => void): void {
    this.alCambiar = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.alTocar = fn;
  }
  setDisabledState(deshabilitado: boolean): void {
    this.deshabilitadoForm.set(deshabilitado);
    if (deshabilitado) this.abierto.set(false);
  }

  // --- Apertura y cierre ---
  protected alternar(): void {
    if (this.abierto()) this.cerrar(false);
    else this.abrir();
  }

  private abrir(): void {
    if (this.inactivo()) return;
    const hoy = hoyIso();
    this.hoy.set(hoy);
    this.borrador.set(this.valor());
    let mes = this.valor() || hoy;
    if (!this.valor()) {
      if (mes > this.maximoEfectivo()) mes = this.maximoEfectivo();
      if (mes < this.minimoEfectivo()) mes = this.minimoEfectivo();
    }
    this.mesInicial.set(mes);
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

  // --- Elección ---
  protected elegirDia(iso: string): void {
    this.borrador.set(iso);
  }

  /** Borra el borrador sin cerrar ni aplicar. */
  protected limpiar(): void {
    this.borrador.set(null);
  }

  /** Aplica el borrador: la fecha elegida, o vacío si el campo es opcional. */
  protected aplicar(): void {
    if (!this.puedeAplicar()) return;
    const nuevo = this.borrador();
    this.valor.set(nuevo);
    this.alCambiar(nuevo);
    this.cerrar(true);
  }
}
