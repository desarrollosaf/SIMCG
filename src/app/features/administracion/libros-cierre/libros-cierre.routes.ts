import { Routes } from '@angular/router';

export const LIBROS_CIERRE_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./libros-cierre').then((m) => m.LibrosCierre),
  },
];
