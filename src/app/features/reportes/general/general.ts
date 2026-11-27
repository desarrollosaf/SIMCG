import { Component, computed, inject, signal } from '@angular/core';
import {
  CatalogosService,
  Dependencia,
  TipoMovimiento,
} from '../../../core/services/catalogos.service';
import { ReportesService } from '../../../core/services/reportes.service';
import { ToastService } from '../../../core/services/toast.service';
import { BarraAcciones } from '../../../shared/barra/barra-acciones';
import { Icono } from '../../../shared/icono/icono';
import { descargarBlob, nombreDeContentDisposition } from '../../../shared/utils/descarga';

/** Valor del selector que pide todas las dependencias (no depende del tamaño del catálogo). */
export const TODAS = 'TODAS';

/** Excel general de declaraciones por dependencia, rango de fechas, movimiento y envío. */
@Component({
  selector: 'app-reportes-general',
  standalone: true,
  imports: [BarraAcciones, Icono],
  templateUrl: './general.html',
  styleUrl: './general.scss',
})
export class ReportesGeneral {
  private readonly reportes = inject(ReportesService);
  private readonly catalogos = inject(CatalogosService);
  private readonly toast = inject(ToastService);

  protected readonly todas = TODAS;
  protected readonly dependencias = signal<Dependencia[]>([]);
  protected readonly tiposMovimiento = signal<TipoMovimiento[]>([]);
  protected readonly dependencia = signal('');
  protected readonly fechaInicio = signal('');
  protected readonly fechaFin = signal('');
  protected readonly tipoMovimiento = signal('');
  protected readonly enviados = signal('');
  protected readonly exportando = signal(false);
  protected readonly catalogosConError = signal(false);

  protected readonly completo = computed(
    () =>
      !!this.dependencia() &&
      !!this.fechaInicio() &&
      !!this.fechaFin() &&
      !!this.tipoMovimiento() &&
      !!this.enviados(),
  );

  constructor() {
    this.catalogos.dependencias().subscribe({
      next: (lista) => this.dependencias.set(lista),
      error: (err: unknown) => this.falloCatalogo(err),
    });
    this.catalogos.tiposMovimiento().subscribe({
      next: (lista) => this.tiposMovimiento.set(lista),
      error: (err: unknown) => this.falloCatalogo(err),
    });
  }

  protected alCambiar(
    campo: 'dependencia' | 'fechaInicio' | 'fechaFin' | 'tipoMovimiento' | 'enviados',
    evento: Event,
  ): void {
    this[campo].set((evento.target as HTMLInputElement | HTMLSelectElement).value);
  }

  protected generar(): void {
    if (this.exportando()) return;
    if (!this.completo()) {
      this.toast.error('Favor de llenar todos los campos');
      return;
    }
    if (this.fechaFin() < this.fechaInicio()) {
      this.toast.error('La fecha de término no puede ser anterior a la de inicio');
      return;
    }
    this.exportando.set(true);
    this.reportes
      .excelGeneral({
        dependencia: this.dependencia() === TODAS ? TODAS : Number(this.dependencia()),
        fechaInicio: this.fechaInicio(),
        fechaFin: this.fechaFin(),
        tipoMovimientoId: Number(this.tipoMovimiento()),
        enviados: this.enviados() === '1',
      })
      .subscribe({
        next: (respuesta) => {
          this.exportando.set(false);
          if (respuesta.body) {
            descargarBlob(respuesta.body, nombreDeContentDisposition(respuesta) ?? 'general.xlsx');
          }
        },
        error: (err: unknown) => {
          this.exportando.set(false);
          this.toast.errorHttp(err, 'No se pudo generar el reporte.');
        },
      });
  }

  private falloCatalogo(err: unknown): void {
    // Un solo aviso aunque fallen los dos catálogos.
    if (this.catalogosConError()) return;
    this.catalogosConError.set(true);
    this.toast.errorHttp(err, 'No se pudieron cargar los catálogos.');
  }
}
