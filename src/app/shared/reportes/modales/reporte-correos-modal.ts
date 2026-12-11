import { Component, inject, input, output, signal } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { DeteccionService, TipoReporteCorreo } from '../../../core/services/deteccion.service';
import { ToastService } from '../../../core/services/toast.service';
import { Modal } from '../../modal/modal';
import { RangoFechas, ValorRangoFechas } from '../../rango-fechas/rango-fechas';
import { descargarBlob, nombreDeContentDisposition } from '../../utils/descarga';

/** Modal «Reporte correos preventivos»: pide el rango de fechas y descarga el Excel. */
@Component({
  selector: 'app-reporte-correos-modal',
  standalone: true,
  imports: [ReactiveFormsModule, Modal, RangoFechas],
  templateUrl: './reporte-correos-modal.html',
  styleUrl: './modales.scss',
})
export class ReporteCorreosModal {
  private readonly fb = inject(FormBuilder);
  private readonly reportes = inject(DeteccionService);
  private readonly toast = inject(ToastService);

  readonly tipo = input<TipoReporteCorreo>('PREVENTIVO');
  readonly cerrar = output<void>();

  protected readonly guardando = signal(false);
  protected readonly intentado = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    rango: this.fb.nonNullable.control<ValorRangoFechas>(
      { inicio: null, fin: null },
      (c: AbstractControl) => (c.value?.inicio && c.value?.fin ? null : { required: true }),
    ),
  });

  protected invalido(): boolean {
    const c = this.form.controls.rango;
    return c.invalid && (c.touched || this.intentado());
  }

  generar(): void {
    this.intentado.set(true);
    if (this.form.invalid || this.guardando()) {
      this.form.markAllAsTouched();
      return;
    }
    const { inicio: fechaInicio, fin: fechaFin } = this.form.getRawValue().rango;
    if (!fechaInicio || !fechaFin) return;
    this.guardando.set(true);
    this.reportes.excelCorreos(this.tipo(), fechaInicio, fechaFin).subscribe({
      next: (respuesta) => {
        this.guardando.set(false);
        if (respuesta.body) {
          descargarBlob(respuesta.body, nombreDeContentDisposition(respuesta) ?? 'oficios.xlsx');
        }
        this.cerrar.emit();
      },
      error: (err: unknown) => {
        this.guardando.set(false);
        this.toast.errorHttp(err, 'No se pudo generar el reporte.');
      },
    });
  }
}
