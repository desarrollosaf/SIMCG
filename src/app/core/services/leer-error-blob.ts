import { HttpErrorResponse } from '@angular/common/http';
import { OperatorFunction, catchError, from, switchMap, throwError } from 'rxjs';

/**
 * Con responseType blob, un error JSON del servidor llega como Blob: se vuelve a
 * leer para que `ToastService.errorHttp` encuentre el mensaje.
 */
export function leerErrorDeBlob<T>(): OperatorFunction<T, T> {
  return catchError((err: unknown) => {
    if (!(err instanceof HttpErrorResponse) || !(err.error instanceof Blob)) {
      return throwError(() => err);
    }
    return from(err.error.text()).pipe(
      switchMap((texto) => {
        let cuerpo: unknown = null;
        try {
          cuerpo = JSON.parse(texto);
        } catch {
          /* el cuerpo no era JSON: se deja vacío */
        }
        return throwError(
          () =>
            new HttpErrorResponse({
              error: cuerpo,
              status: err.status,
              statusText: err.statusText,
              url: err.url ?? undefined,
              headers: err.headers,
            }),
        );
      }),
    );
  });
}
