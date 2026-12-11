import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { finalize } from 'rxjs';
import { GenerandoService } from '../services/generando.service';

/** Toda descarga de archivo (PDF, Excel) avisa en pantalla mientras el sistema la genera. */
export const generandoInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.responseType !== 'blob') return next(req);
  const generando = inject(GenerandoService);
  generando.inicia();
  return next(req).pipe(finalize(() => generando.termina()));
};
