import { Routes } from '@angular/router';
import { roleGuard } from '../../core/guards/role.guard';

export const PADRON_ROUTES: Routes = [
  {
    path: 'servidores',
    canActivate: [roleGuard('servidores')],
    loadChildren: () => import('./servidores/servidores.routes').then((m) => m.SERVIDORES_ROUTES),
  },
  {
    path: 'carga-registros',
    canActivate: [roleGuard('carga-registros')],
    loadChildren: () =>
      import('./carga-registros/carga-registros.routes').then((m) => m.CARGA_REGISTROS_ROUTES),
  },
];
