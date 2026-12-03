import { Routes } from '@angular/router';
import { roleGuard } from '../../core/guards/role.guard';

export const REPORTES_ROUTES: Routes = [
  {
    path: 'general',
    canActivate: [roleGuard('reportes')],
    data: { titulo: 'Reporte General' },
    loadComponent: () => import('./general/general').then((m) => m.ReportesGeneral),
  },
  {
    path: 'no-obligados',
    canActivate: [roleGuard('reportes')],
    data: { titulo: 'Reporte No Obligados' },
    loadComponent: () => import('./no-obligados/no-obligados').then((m) => m.ReportesNoObligados),
  },
  {
    path: 'situacion-padron',
    canActivate: [roleGuard('reportes')],
    data: { titulo: 'Situación del Padrón' },
    loadComponent: () =>
      import('./situacion-padron/situacion-padron').then((m) => m.ReportesSituacionPadron),
  },
  {
    path: 'situacion-servidor',
    canActivate: [roleGuard('reportes')],
    data: { titulo: 'Consultar situación del Servidor Público' },
    loadComponent: () =>
      import('./situacion-servidor/situacion-servidor').then((m) => m.ReportesSituacionServidor),
  },
  {
    path: 'situacion-dependencia',
    canActivate: [roleGuard('reportes')],
    data: { titulo: 'Consultar situación Dependencias' },
    loadComponent: () =>
      import('./situacion-dependencia/situacion-dependencia').then(
        (m) => m.ReportesSituacionDependencia,
      ),
  },
];
