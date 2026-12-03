import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** Mensaje que se muestra cuando un texto trae etiquetas HTML o scripts. */
export const MENSAJE_SIN_ETIQUETAS = 'No se permiten etiquetas HTML ni scripts.';

const ETIQUETAS = /<[a-z/!?]|javascript:/i;

/** Indica si el texto parece contener una etiqueta HTML o un script. */
export function contieneEtiquetas(texto: unknown): boolean {
  return typeof texto === 'string' && ETIQUETAS.test(texto);
}

/** Marca el error `sinEtiquetas` si el texto contiene `<` + letra, `/`, `!` o `?`, o `javascript:`. */
export const sinEtiquetas: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  contieneEtiquetas(control.value) ? { sinEtiquetas: MENSAJE_SIN_ETIQUETAS } : null;
