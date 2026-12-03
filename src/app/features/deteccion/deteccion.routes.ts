import { Routes } from '@angular/router';
import { roleGuard } from '../../core/guards/role.guard';

export const DETECCION_ROUTES: Routes = [
  {
    path: 'omisos',
    canActivate: [roleGuard('deteccion')],
    loadComponent: () => import('./omisos/omisos').then((m) => m.ReportesOmisos),
  },
  {
    path: 'preventivos',
    canActivate: [roleGuard('deteccion')],
    loadComponent: () => import('./preventivos/preventivos').then((m) => m.ReportesPreventivos),
  },
];
