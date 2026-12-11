import { Component, inject } from '@angular/core';
import { GenerandoService } from '../../core/services/generando.service';
import { ToastAccion, ToastService } from '../../core/services/toast.service';
import { Icono } from '../icono/icono';

@Component({
  selector: 'app-toast-container',
  standalone: true,
  imports: [Icono],
  templateUrl: './toast-container.html',
  styleUrl: './toast-container.scss',
})
export class ToastContainer {
  protected readonly toastService = inject(ToastService);
  /** Aviso fijo mientras se genera un PDF o un Excel. */
  protected readonly generando = inject(GenerandoService);

  protected ejecutarAccion(id: number, accion: ToastAccion): void {
    accion.ejecutar();
    this.toastService.dismiss(id);
  }
}
