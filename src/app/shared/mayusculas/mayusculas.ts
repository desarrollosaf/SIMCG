import { Directive, inject } from '@angular/core';
import { NgControl } from '@angular/forms';

/**
 * Muestra en mayúsculas lo que se captura, como lo normaliza el backend. Actualiza el
 * control del formulario sin emitir eventos y deja el texto en el campo.
 */
@Directive({
  selector: 'input[appMayusculas], textarea[appMayusculas]',
  standalone: true,
  host: { '(input)': 'alEscribir($event)' },
})
export class Mayusculas {
  private readonly control = inject(NgControl, { optional: true, self: true });

  protected alEscribir(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const valor = campo.value.toUpperCase();
    this.control?.control?.setValue(valor, { emitEvent: false });
    campo.value = valor;
  }
}
