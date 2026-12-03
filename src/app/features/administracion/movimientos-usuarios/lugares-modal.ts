import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, OnInit, inject, output, signal } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import {
  MovimientosUsuariosService,
  LugarIp,
} from '../../../core/services/movimientos-usuarios.service';
import { ToastService } from '../../../core/services/toast.service';
import { ConfirmacionService } from '../../../shared/confirmacion/confirmacion.service';
import { EstadoError, EstadoVacio } from '../../../shared/estado/estado';
import { Icono } from '../../../shared/icono/icono';
import { Modal } from '../../../shared/modal/modal';
import { sinEtiquetas } from '../../../shared/utils/validadores';
import { mensajeDeError } from '../../../shared/utils/descarga';
import { esIpOCidr } from './ip-valida';

const ipValida = (control: AbstractControl): ValidationErrors | null => {
  const valor = String(control.value ?? '').trim();
  return valor && !esIpOCidr(valor) ? { ip: true } : null;
};

/**
 * Catálogo de lugares de conexión (IP exacta o rango CIDR). Con él la bitácora dice desde dónde
 * se conectó cada usuario. Solo lo abre el Administrador.
 */
@Component({
  selector: 'app-lugares-modal',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EstadoError, EstadoVacio, Icono, Modal, ReactiveFormsModule],
  templateUrl: './lugares-modal.html',
  styleUrl: './lugares-modal.scss',
})
export class LugaresModal implements OnInit {
  private readonly auditoria = inject(MovimientosUsuariosService);
  private readonly toast = inject(ToastService);
  private readonly confirmacion = inject(ConfirmacionService);
  private readonly fb = inject(FormBuilder);

  /** Avisa que el catálogo cambió (la bitácora vuelve a consultarse con los nombres nuevos). */
  readonly cambio = output<void>();
  readonly cerrar = output<void>();

  protected readonly lugares = signal<LugarIp[]>([]);
  protected readonly cargando = signal(true);
  protected readonly conError = signal(false);
  protected readonly guardando = signal(false);
  /** Lugar que se está editando (null = alta). */
  protected readonly editando = signal<LugarIp | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.maxLength(100), sinEtiquetas]],
    ipORango: ['', [Validators.required, Validators.maxLength(45), ipValida]],
  });

  ngOnInit(): void {
    this.cargar();
  }

  protected cargar(): void {
    this.cargando.set(true);
    this.conError.set(false);
    this.auditoria.lugares().subscribe({
      next: (lista) => {
        this.lugares.set(lista);
        this.cargando.set(false);
      },
      error: (err: unknown) => {
        this.cargando.set(false);
        this.conError.set(true);
        this.toast.errorHttp(err, 'No se pudo consultar el catálogo de lugares.');
      },
    });
  }

  protected invalido(campo: 'nombre' | 'ipORango'): boolean {
    const control = this.form.controls[campo];
    return control.invalid && (control.dirty || control.touched);
  }

  protected editar(lugar: LugarIp): void {
    this.editando.set(lugar);
    this.form.reset({ nombre: lugar.nombre, ipORango: lugar.ipORango });
  }

  protected cancelarEdicion(): void {
    this.editando.set(null);
    this.form.reset({ nombre: '', ipORango: '' });
  }

  protected guardar(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.guardando()) return;
    const datos = {
      nombre: this.form.controls.nombre.value.trim(),
      ipORango: this.form.controls.ipORango.value.trim(),
    };
    const lugar = this.editando();
    this.guardando.set(true);
    const peticion = lugar
      ? this.auditoria.actualizarLugar(lugar.id, datos)
      : this.auditoria.crearLugar(datos);
    peticion.subscribe({
      next: () => {
        this.guardando.set(false);
        this.toast.success(lugar ? 'Lugar actualizado.' : 'Lugar agregado.');
        this.cancelarEdicion();
        this.cargar();
        this.cambio.emit();
      },
      error: (err: HttpErrorResponse) => {
        this.guardando.set(false);
        this.toast.error(mensajeDeError(err) ?? 'No se pudo guardar el lugar.');
      },
    });
  }

  protected async eliminar(lugar: LugarIp): Promise<void> {
    try {
      const confirmado = await this.confirmacion.confirmar({
        tipo: 'peligro',
        titulo: '¿Eliminar este lugar?',
        mensaje: `${lugar.nombre} (${lugar.ipORango}) dejará de reconocerse en la bitácora.`,
        textoConfirmar: 'Sí, eliminar',
        alConfirmar: () => firstValueFrom(this.auditoria.eliminarLugar(lugar.id)),
      });
      if (!confirmado) return;
      this.toast.success('Lugar eliminado.');
      if (this.editando()?.id === lugar.id) this.cancelarEdicion();
      this.cargar();
      this.cambio.emit();
    } catch (error) {
      this.toast.error(
        mensajeDeError(error as HttpErrorResponse) ?? 'No se pudo eliminar el lugar.',
      );
    }
  }
}
