import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CatalogosService, Dependencia, Direccion } from '../../core/services/catalogos.service';
import {
  EstadoEnvio,
  NotificacionesService,
  ResumenDestinatarios,
} from '../../core/services/notificaciones.service';
import { ToastService } from '../../core/services/toast.service';
import { Ayuda } from '../../shared/ayuda/ayuda';
import { ConfirmacionService } from '../../shared/confirmacion/confirmacion.service';
import { FileUpload } from '../../shared/file-upload/file-upload';
import { contieneEtiquetas, MENSAJE_SIN_ETIQUETAS } from '../../shared/utils/validadores';
import { Icono } from '../../shared/icono/icono';

export const MAX_IMAGEN_BYTES = 5 * 1024 * 1024;
export const EXTENSIONES_IMAGEN = ['.png', '.jpg', '.jpeg', '.gif'] as const;
export const INTERVALO_SEGUIMIENTO_MS = 2000;

/** Notificaciones por correo a los obligados a presentar declaraciones de una dependencia. */
@Component({
  selector: 'app-notificaciones',
  standalone: true,
  imports: [Ayuda, FileUpload, Icono],
  templateUrl: './notificaciones.html',
  styleUrl: './notificaciones.scss',
})
export class Notificaciones implements OnDestroy {
  private readonly notificaciones = inject(NotificacionesService);
  private readonly catalogos = inject(CatalogosService);
  private readonly confirmacion = inject(ConfirmacionService);
  private readonly toast = inject(ToastService);
  private temporizador: ReturnType<typeof setTimeout> | null = null;

  protected readonly extensiones = EXTENSIONES_IMAGEN;
  protected readonly maxBytes = MAX_IMAGEN_BYTES;

  protected readonly dependencias = signal<Dependencia[]>([]);
  protected readonly direcciones = signal<Direccion[]>([]);
  protected readonly encabezado = signal('');
  protected readonly dependencia = signal('');
  protected readonly direccion = signal('');
  protected readonly mensaje = signal('');
  protected readonly imagen = signal<File | null>(null);

  protected readonly resumen = signal<ResumenDestinatarios | null>(null);
  protected readonly contando = signal(false);
  protected readonly envio = signal<EstadoEnvio | null>(null);
  protected readonly intentado = signal(false);
  protected readonly trabajando = signal(false);

  protected readonly completo = computed(
    () => !!this.encabezado().trim() && !!this.dependencia() && !!this.mensaje().trim(),
  );
  protected readonly encabezadoConEtiquetas = computed(() => contieneEtiquetas(this.encabezado()));
  protected readonly mensajeConEtiquetas = computed(() => contieneEtiquetas(this.mensaje()));
  protected readonly mensajeSinEtiquetas = MENSAJE_SIN_ETIQUETAS;
  protected readonly progreso = computed(() => {
    const e = this.envio();
    return e && e.total > 0 ? Math.round(((e.enviados + e.fallidos) / e.total) * 100) : 0;
  });
  protected readonly enCurso = computed(() => this.envio()?.estado === 'enviando');

  constructor() {
    this.catalogos.dependencias().subscribe({
      next: (lista) => this.dependencias.set(lista),
      error: (err: unknown) => this.toast.errorHttp(err, 'No se pudieron cargar las dependencias.'),
    });
  }

  ngOnDestroy(): void {
    this.detenerSeguimiento();
  }

  protected alEscribir(campo: 'encabezado' | 'mensaje', evento: Event): void {
    const valor = (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
    this[campo].set(campo === 'encabezado' ? valor.toUpperCase() : valor);
  }

  protected alCambiarDependencia(evento: Event): void {
    this.dependencia.set((evento.target as HTMLSelectElement).value);
    this.direccion.set('');
    this.direcciones.set([]);
    this.resumen.set(null);
    if (!this.dependencia()) return;
    this.catalogos.direcciones(Number(this.dependencia())).subscribe({
      next: (lista) => this.direcciones.set(lista),
      error: (err: unknown) => this.toast.errorHttp(err, 'No se pudieron cargar las direcciones.'),
    });
  }

  protected alCambiarDireccion(evento: Event): void {
    this.direccion.set((evento.target as HTMLSelectElement).value);
    this.resumen.set(null);
  }

  protected textoOmitidos(r: ResumenDestinatarios): string {
    const n = r.omitidosConclusion;
    return n > 0 ? ` (${n} omitido${n === 1 ? '' : 's'} por conclusión)` : '';
  }

  /** Cuántos correos saldrían con la dependencia y dirección elegidas. */
  protected contar(): void {
    if (!this.dependencia() || this.contando()) return;
    this.contando.set(true);
    this.notificaciones
      .destinatarios(Number(this.dependencia()), Number(this.direccion()) || null)
      .subscribe({
        next: (r) => {
          this.contando.set(false);
          this.resumen.set(r);
        },
        error: (err: unknown) => {
          this.contando.set(false);
          this.toast.errorHttp(err, 'No se pudo contar a los destinatarios.');
        },
      });
  }

  protected async enviar(): Promise<void> {
    this.intentado.set(true);
    if (this.trabajando() || this.enCurso()) return;
    if (!this.completo()) {
      this.toast.error('Favor de llenar todos los campos obligatorios');
      return;
    }
    if (this.encabezadoConEtiquetas() || this.mensajeConEtiquetas()) {
      this.toast.error(MENSAJE_SIN_ETIQUETAS);
      return;
    }
    const dependencia = Number(this.dependencia());
    const direccion = Number(this.direccion()) || null;

    this.trabajando.set(true);
    let resumen: ResumenDestinatarios;
    try {
      resumen = await firstValueFrom(this.notificaciones.destinatarios(dependencia, direccion));
    } catch (err) {
      this.trabajando.set(false);
      this.toast.errorHttp(err, 'No se pudo contar a los destinatarios.');
      return;
    }
    this.resumen.set(resumen);
    if (resumen.total === 0) {
      this.trabajando.set(false);
      this.toast.error('No hay destinatarios con correo para esa dependencia y dirección.');
      return;
    }

    const aviso =
      resumen.modo === 'real'
        ? 'Los correos saldrán a los destinatarios reales.'
        : resumen.modo === 'pruebas'
          ? 'Envíos desactivados: los correos solo llegarán al buzón de pruebas.'
          : 'Envíos desactivados: no saldrá ningún correo.';
    const plural = resumen.total === 1 ? '' : 'es';
    try {
      const confirmado = await this.confirmacion.confirmar({
        titulo: 'Enviar notificación',
        mensaje: `Se enviará el correo a ${resumen.total} servidor${plural} público${resumen.total === 1 ? '' : 's'}. ¿Deseas continuar?`,
        detalle: aviso,
        textoConfirmar: 'Enviar',
        textoProcesando: 'Enviando…',
        tipo: resumen.modo === 'real' ? 'advertencia' : 'pregunta',
        alConfirmar: () => this.iniciarEnvio(dependencia, direccion),
      });
      if (confirmado)
        this.toast.success('Envío iniciado. Puedes seguir el avance en esta pantalla.');
    } catch (err) {
      this.toast.errorHttp(err, 'No se pudo enviar la notificación.');
    } finally {
      this.trabajando.set(false);
    }
  }

  private async iniciarEnvio(dependencia: number, direccion: number | null): Promise<void> {
    const estado = await firstValueFrom(
      this.notificaciones.enviar({
        encabezado: this.encabezado().trim(),
        dependencia,
        direccion,
        mensaje: this.mensaje().trim(),
        imagen: this.imagen(),
      }),
    );
    this.envio.set(estado);
    this.seguir(estado.id);
  }

  private seguir(id: string): void {
    this.detenerSeguimiento();
    this.temporizador = setTimeout(() => {
      this.notificaciones.estado(id).subscribe({
        next: (estado) => {
          this.envio.set(estado);
          if (estado.estado === 'enviando') this.seguir(id);
          else this.terminado(estado);
        },
        error: (err: unknown) => {
          this.toast.errorHttp(err, 'No se pudo consultar el avance del envío.');
        },
      });
    }, INTERVALO_SEGUIMIENTO_MS);
  }

  private terminado(estado: EstadoEnvio): void {
    if (estado.fallidos === 0) {
      this.toast.success(`Notificación enviada a ${estado.enviados} destinatarios.`);
      this.limpiar();
    } else {
      this.toast.error(`Se enviaron ${estado.enviados} y fallaron ${estado.fallidos}.`);
    }
  }

  private limpiar(): void {
    this.encabezado.set('');
    this.mensaje.set('');
    this.imagen.set(null);
    this.intentado.set(false);
    this.resumen.set(null);
  }

  private detenerSeguimiento(): void {
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = null;
  }
}
