import { AbstractControl, ValidationErrors, ValidatorFn, Validators } from '@angular/forms';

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

/** Texto que no puede quedar en blanco (solo espacios). */
export const noVacio = Validators.pattern(/\S/);

/** CURP de 18 posiciones. */
export const CURP = /^[A-Z]{4}\d{6}[HMX][A-Z]{5}[A-Z\d]\d$/;

/** RFC de persona física sin homoclave (4 letras y 6 dígitos). */
export const RFC = /^[A-ZÑ&]{4}\d{6}$/;

/** Correo electrónico. */
export const EMAIL = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
