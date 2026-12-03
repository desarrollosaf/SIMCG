import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { roleGuard } from './core/guards/role.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadChildren: () => import('./features/login/login.routes').then((m) => m.LOGIN_ROUTES),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell/shell').then((m) => m.Shell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'home' },
      {
        path: 'home',
        loadChildren: () => import('./features/home/home.routes').then((m) => m.HOME_ROUTES),
      },

      // Redirecciones desde las rutas anteriores (enlaces guardados).
      { path: 'servidores', pathMatch: 'full', redirectTo: '/padron/servidores' },
      { path: 'servidores/nuevo', redirectTo: '/padron/servidores/nuevo' },
      { path: 'servidores/:id/editar', redirectTo: '/padron/servidores/:id/editar' },
      { path: 'servidores/:id/movimientos', redirectTo: '/padron/servidores/:id/movimientos' },
      { path: 'cargas', pathMatch: 'full', redirectTo: '/padron/carga-registros' },
      { path: 'padron/cargas', redirectTo: '/padron/carga-registros' },
      {
        path: 'declaraciones/fiscal-aclaraciones',
        redirectTo: '/declaraciones/aclaraciones-fiscal',
      },
      {
        path: 'reportes/situacion-dependencias',
        redirectTo: '/reportes/situacion-dependencia',
      },
      { path: 'reportes', pathMatch: 'full', redirectTo: '/reportes/general' },
      { path: 'reportes/omisos', redirectTo: '/deteccion/omisos' },
      { path: 'reportes/preventivos', redirectTo: '/deteccion/preventivos' },
      { path: 'estadisticas/situacion-padron', redirectTo: '/reportes/situacion-padron' },
      { path: 'libros-actas', redirectTo: '/administracion/libros-cierre' },
      {
        path: 'administracion/auditoria',
        redirectTo: '/administracion/movimientos-usuarios',
      },

      {
        path: 'padron',
        loadChildren: () => import('./features/padron/padron.routes').then((m) => m.PADRON_ROUTES),
      },
      {
        path: 'declaraciones',
        loadChildren: () =>
          import('./features/declaraciones/declaraciones.routes').then(
            (m) => m.DECLARACIONES_ROUTES,
          ),
      },
      {
        path: 'deteccion',
        loadChildren: () =>
          import('./features/deteccion/deteccion.routes').then((m) => m.DETECCION_ROUTES),
      },
      {
        path: 'reportes',
        loadChildren: () =>
          import('./features/reportes/reportes.routes').then((m) => m.REPORTES_ROUTES),
      },
      {
        path: 'estadisticas',
        canActivate: [roleGuard('estadisticas')],
        data: { titulo: 'Estadísticas por tipo' },
        loadComponent: () =>
          import('./features/estadisticas/estadisticas').then((m) => m.EstadisticasPagina),
      },
      {
        path: 'notificaciones',
        canActivate: [roleGuard('notificaciones')],
        data: { titulo: 'Notificaciones' },
        loadComponent: () =>
          import('./features/notificaciones/notificaciones').then((m) => m.Notificaciones),
      },
      {
        path: 'administracion',
        loadChildren: () =>
          import('./features/administracion/administracion.routes').then(
            (m) => m.ADMINISTRACION_ROUTES,
          ),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
