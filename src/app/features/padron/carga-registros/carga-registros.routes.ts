import { Routes } from '@angular/router';

export const CARGA_REGISTROS_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./carga-registros').then((m) => m.CargaRegistros),
  },
];
