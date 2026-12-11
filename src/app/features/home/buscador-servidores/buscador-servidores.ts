import {
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { Subject, catchError, debounceTime, map, of, switchMap } from 'rxjs';
import { ServidoresService } from '../../../core/services/servidores.service';
import { Icono } from '../../../shared/icono/icono';
import { Segmento, resaltar } from './resaltar';

export interface Resultado {
  id: string;
  nombre: Segmento[];
  curp: Segmento[];
  dependencia: Segmento[];
  /** Nombre completo: lo que se busca en el padrón al elegirlo. */
  completo: string;
}

export const MIN_CARACTERES = 3;
export const MAX_SERVIDORES = 6;

/** Buscador de servidores públicos de la portada: siempre visible, con sugerencias al escribir. */
@Component({
  selector: 'app-buscador-servidores',
  standalone: true,
  imports: [Icono],
  templateUrl: './buscador-servidores.html',
  styleUrl: './buscador-servidores.scss',
})
export class BuscadorServidores {
  private readonly router = inject(Router);
  private readonly servidoresService = inject(ServidoresService);

  protected readonly entrada = viewChild<ElementRef<HTMLInputElement>>('entrada');
  protected readonly texto = signal('');
  protected readonly seleccion = signal(0);
  protected readonly cargando = signal(false);
  protected readonly enfocado = signal(false);
  protected readonly error = signal(false);
  protected readonly resultados = signal<Resultado[]>([]);
  protected readonly total = signal(0);
  private readonly consulta$ = new Subject<string>();

  protected readonly consulta = computed(() => this.texto().trim());
  protected readonly abierto = computed(() => this.enfocado() && this.consulta() !== '');
  protected readonly pocosCaracteres = computed(
    () => this.consulta() !== '' && this.consulta().length < MIN_CARACTERES,
  );
  protected readonly sinResultados = computed(
    () =>
      !this.cargando() &&
      !this.error() &&
      !this.pocosCaracteres() &&
      this.resultados().length === 0,
  );
  protected readonly hayMas = computed(() => this.total() > this.resultados().length);
  protected readonly activoId = computed(() =>
    this.abierto() ? (this.resultados()[this.seleccion()]?.id ?? null) : null,
  );

  constructor() {
    this.consulta$
      .pipe(
        debounceTime(300),
        // switchMap cancela la petición anterior cuando llega una consulta nueva.
        switchMap((q) =>
          q.length < MIN_CARACTERES
            ? of(null)
            : this.servidoresService
                .listar({
                  inicio: 0,
                  limite: MAX_SERVIDORES,
                  buscar: q,
                  ordenar: 'nombre',
                  direccion: 'asc',
                })
                .pipe(
                  map((pagina) => ({ q, pagina, fallo: false })),
                  catchError(() => of({ q, pagina: null, fallo: true })),
                ),
        ),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe((res) => {
        if (!res) return;
        // Respuesta de una consulta que ya no es la vigente: se descarta.
        if (res.q !== this.consulta()) return;
        this.cargando.set(false);
        this.error.set(res.fallo);
        this.total.set(res.pagina?.total ?? 0);
        this.resultados.set(
          (res.pagina?.filas ?? []).map((f) => ({
            id: `bs-srv-${f.id}`,
            nombre: resaltar(f.nombre, res.q),
            curp: resaltar(f.curp ?? '', res.q),
            dependencia: resaltar(f.dependencia ?? '', res.q),
            completo: f.nombre,
          })),
        );
        if (this.seleccion() >= this.resultados().length) this.seleccion.set(0);
      });

    // En pantallas táctiles no se enfoca solo para no abrir el teclado.
    afterNextRender(() => {
      if (window.matchMedia?.('(pointer: fine)').matches) this.entrada()?.nativeElement.focus();
    });
  }

  protected escribir(valor: string): void {
    this.texto.set(valor);
    this.seleccion.set(0);
    this.resultados.set([]);
    this.total.set(0);
    this.error.set(false);
    this.cargando.set(valor.trim().length >= MIN_CARACTERES);
    this.consulta$.next(valor.trim());
  }

  protected alEnfocar(): void {
    this.enfocado.set(true);
  }

  protected alDesenfocar(): void {
    this.enfocado.set(false);
  }

  @HostListener('document:keydown', ['$event'])
  protected atajo(evento: KeyboardEvent): void {
    if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === 'k') {
      evento.preventDefault();
      this.enfocar();
    }
  }

  protected enfocar(): void {
    const el = this.entrada()?.nativeElement;
    el?.focus();
    el?.select();
  }

  protected teclado(evento: KeyboardEvent): void {
    const total = this.resultados().length;
    switch (evento.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        if (!total || !this.abierto()) return;
        evento.preventDefault();
        this.seleccion.update((i) => (i + (evento.key === 'ArrowDown' ? 1 : -1) + total) % total);
        document.getElementById(this.activoId() ?? '')?.scrollIntoView?.({ block: 'nearest' });
        break;
      case 'Enter': {
        const r = this.resultados()[this.seleccion()];
        if (r && this.abierto() && !this.cargando()) {
          evento.preventDefault();
          this.ir(r);
        }
        break;
      }
      case 'Escape':
        evento.preventDefault();
        this.limpiar();
        break;
    }
  }

  /** Deja al servidor público en el buscador del padrón; ahí se elige ver movimientos o editar. */
  protected ir(r: Resultado): void {
    this.limpiar();
    this.irAlPadron(r.completo);
  }

  /** Lleva al listado completo con la búsqueda aplicada; sin texto suficiente solo enfoca. */
  protected verTodos(): void {
    const q = this.consulta();
    if (q.length < MIN_CARACTERES) {
      this.enfocar();
      return;
    }
    this.irAlPadron(q);
  }

  private irAlPadron(buscar: string): void {
    void this.router.navigate(['/padron/servidores'], { queryParams: { buscar } });
  }

  private limpiar(): void {
    this.texto.set('');
    this.seleccion.set(0);
    this.resultados.set([]);
    this.total.set(0);
    this.error.set(false);
    this.cargando.set(false);
    this.consulta$.next('');
  }
}
