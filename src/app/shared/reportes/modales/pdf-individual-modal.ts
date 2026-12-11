import { Component, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ReportesService, ServidorSituacion } from '../../../core/services/reportes.service';
import { ToastService } from '../../../core/services/toast.service';
import { Modal } from '../../modal/modal';
import { noVacio, sinEtiquetas } from '../../utils/validadores';
import { abrirPdf } from '../../utils/descarga';

/** Nombre completo para el subtítulo del modal y las búsquedas. */
export function nombreServidor(s: ServidorSituacion): string {
  return [s.nombre, s.primerApellido, s.segundoApellido]
    .filter((p): p is string => !!p && p.trim() !== '')
    .join(' ');
}

/** Modal «PDF Individual»: pide la documentación soporte y abre el PDF en una pestaña nueva. */
@Component({
  selector: 'app-pdf-individual-modal',
  standalone: true,
  imports: [ReactiveFormsModule, Modal],
  templateUrl: './pdf-individual-modal.html',
  styleUrl: './modales.scss',
})
export class PdfIndividualModal {
  private readonly fb = inject(FormBuilder);
  private readonly reportes = inject(ReportesService);
  private readonly toast = inject(ToastService);

  readonly servidor = input.required<ServidorSituacion>();
  readonly cerrar = output<void>();

  protected readonly guardando = signal(false);
  protected readonly intentado = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    observaciones: ['', [Validators.required, noVacio, Validators.maxLength(5000), sinEtiquetas]],
  });

  protected nombre(): string {
    return nombreServidor(this.servidor());
  }

  protected invalido(): boolean {
    const c = this.form.controls.observaciones;
    return c.invalid && (c.touched || this.intentado());
  }

  guardar(): void {
    this.intentado.set(true);
    if (this.form.invalid || this.guardando()) {
      this.form.markAllAsTouched();
      return;
    }
    this.guardando.set(true);
    this.reportes
      .pdfSituacionServidor(this.servidor().id, this.form.getRawValue().observaciones.trim())
      .subscribe({
        next: (pdf) => {
          this.guardando.set(false);
          abrirPdf(pdf, `situacion-servidor-publico-${this.servidor().curp}.pdf`);
          this.cerrar.emit();
        },
        error: (err: unknown) => {
          this.guardando.set(false);
          this.toast.errorHttp(err, 'No se pudo generar el PDF.');
        },
      });
  }
}
