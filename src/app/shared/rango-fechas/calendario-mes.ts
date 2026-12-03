import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

type Vista = 'dias' | 'meses' | 'anios';

interface CeldaDia {
  iso: string;
  numero: number;
  etiqueta: string;
  desactivado: boolean;
  hoy: boolean;
  enRango: boolean;
  esInicio: boolean;
  esFin: boolean;
}

interface CeldaMes {
  indice: number;
  corto: string;
  etiqueta: string;
  desactivado: boolean;
  seleccionado: boolean;
}

interface CeldaAnio {
  anio: number;
  desactivado: boolean;
  seleccionado: boolean;
}

const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];
const MESES_CORTOS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
];
const DIAS_SEMANA = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

const dos = (n: number): string => String(n).padStart(2, '0');

/** Fecha local → «AAAA-MM-DD» (sin pasar por UTC). */
export function aIso(anio: number, mes: number, dia: number): string {
  return `${String(anio).padStart(4, '0')}-${dos(mes + 1)}-${dos(dia)}`;
}

/** Hoy en hora local como «AAAA-MM-DD». */
export function hoyIso(): string {
  const d = new Date();
  return aIso(d.getFullYear(), d.getMonth(), d.getDate());
}

/** «AAAA-MM-DD» → [año, mes 0-11, día]. */
export function partes(iso: string): [number, number, number] {
  const [a, m, d] = iso.split('-').map(Number);
  return [a, m - 1, d];
}

/** «AAAA-MM-DD» → «dd/mm/aaaa» (o «—» si no hay). */
export function corto(iso: string | null): string {
  if (!iso) return '—';
  const [a, m, d] = partes(iso);
  return `${dos(d)}/${dos(m + 1)}/${a}`;
}

/** «AAAA-MM-DD» → «10 de noviembre de 2026». */
export function largo(iso: string): string {
  const [a, m, d] = partes(iso);
  return `${d} de ${MESES[m]} de ${a}`;
}

const ultimoDia = (anio: number, mes: number): number => new Date(anio, mes + 1, 0).getDate();
const capitalizar = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Un calendario de mes con navegación propia (‹ Mes ▾ Año ▾ ›). Año y mes solo
 * navegan; el día siempre lo toca la persona y se avisa con `diaElegido`.
 * Los días fuera de `minimo`..`maximo` quedan deshabilitados.
 */
@Component({
  selector: 'app-calendario-mes',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './calendario-mes.html',
  styleUrl: './calendario-mes.scss',
})
export class CalendarioMes {
  readonly titulo = input.required<string>();
  /** Fecha elegida en este calendario («AAAA-MM-DD») o null. */
  readonly seleccion = input<string | null>(null);
  readonly rangoInicio = input<string | null>(null);
  readonly rangoFin = input<string | null>(null);
  readonly minimo = input.required<string>();
  readonly maximo = input.required<string>();
  readonly anioMinimo = input.required<number>();
  readonly anioMaximo = input.required<number>();
  /** Fecha cuyo mes se muestra al crear el calendario. */
  readonly mesInicial = input.required<string>();
  /** Día tocado por la persona («AAAA-MM-DD»). */
  readonly diaElegido = output<string>();

  protected readonly semana = DIAS_SEMANA;
  protected readonly vista = signal<Vista>('dias');
  protected readonly anio = linkedSignal(() => partes(this.mesInicial())[0]);
  protected readonly mes = linkedSignal(() => partes(this.mesInicial())[1]);
  protected readonly hoy = signal(hoyIso());

  protected readonly nombreMes = computed(() => capitalizar(MESES[this.mes()]));
  protected readonly cortoSeleccion = computed(() => corto(this.seleccion()));
  protected readonly etiquetaCal = computed(() => `Calendario de ${this.titulo().toLowerCase()}`);

  protected readonly anios = computed<CeldaAnio[]>(() => {
    const lista: CeldaAnio[] = [];
    for (let a = this.anioMinimo(); a <= this.anioMaximo(); a++) {
      lista.push({
        anio: a,
        desactivado: aIso(a, 11, 31) < this.minimo() || aIso(a, 0, 1) > this.maximo(),
        seleccionado: a === this.anio(),
      });
    }
    return lista;
  });

  protected readonly celdasMes = computed<CeldaMes[]>(() => {
    const anio = this.anio();
    const marca = this.seleccion();
    return MESES_CORTOS.map((nombre, indice) => ({
      indice,
      corto: capitalizar(nombre),
      etiqueta: `${capitalizar(MESES[indice])} de ${anio}`,
      desactivado:
        aIso(anio, indice, 1) > this.maximo() ||
        aIso(anio, indice, ultimoDia(anio, indice)) < this.minimo(),
      seleccionado: !!marca && partes(marca)[0] === anio && partes(marca)[1] === indice,
    }));
  });

  /** Huecos antes del día 1 (la semana empieza en lunes). */
  protected readonly huecos = computed(() => {
    const desfase = (new Date(this.anio(), this.mes(), 1).getDay() + 6) % 7;
    return Array.from({ length: desfase }, (_, i) => i);
  });

  protected readonly celdasDia = computed<CeldaDia[]>(() => {
    const anio = this.anio();
    const mes = this.mes();
    const ini = this.rangoInicio();
    const fin = this.rangoFin();
    const hoy = this.hoy();
    return Array.from({ length: ultimoDia(anio, mes) }, (_, i) => {
      const iso = aIso(anio, mes, i + 1);
      return {
        iso,
        numero: i + 1,
        etiqueta: largo(iso),
        desactivado: iso > this.maximo() || iso < this.minimo(),
        hoy: iso === hoy,
        enRango: !!ini && !!fin && iso > ini && iso < fin,
        esInicio: iso === ini,
        esFin: iso === fin,
      };
    });
  });

  protected alternarVista(vista: 'meses' | 'anios'): void {
    this.vista.set(this.vista() === vista ? 'dias' : vista);
  }

  protected mover(n: number): void {
    if (this.vista() === 'dias') {
      const x = new Date(this.anio(), this.mes() + n, 1);
      this.mes.set(x.getMonth());
      this.anio.set(x.getFullYear());
    } else if (this.vista() === 'meses') {
      this.anio.update((a) => a + n);
    }
  }

  protected elegirAnio(anio: number): void {
    this.anio.set(anio);
    this.vista.set('meses');
  }

  protected elegirMes(mes: number): void {
    this.mes.set(mes);
    this.vista.set('dias');
  }
}
