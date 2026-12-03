import { Routes } from '@angular/router';
import { roleGuard } from '../../core/guards/role.guard';

export const ADMINISTRACION_ROUTES: Routes = [
  {
    path: 'usuarios',
    canActivate: [roleGuard('administracion')],
    loadChildren: () => import('./usuarios/usuarios.routes').then((m) => m.USUARIOS_ROUTES),
  },
  {
    path: 'movimientos-usuarios',
    canActivate: [roleGuard('administracion')],
    data: { titulo: 'Movimientos de usuarios' },
    loadComponent: () =>
      import('./movimientos-usuarios/movimientos-usuarios').then((m) => m.MovimientosUsuarios),
  },
  {
    path: 'libros-cierre',
    canActivate: [roleGuard('libros-cierre')],
    loadChildren: () =>
      import('./libros-cierre/libros-cierre.routes').then((m) => m.LIBROS_CIERRE_ROUTES),
  },
];
