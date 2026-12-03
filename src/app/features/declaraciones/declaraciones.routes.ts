import { Routes } from '@angular/router';
import { roleGuard } from '../../core/guards/role.guard';

const fiscal = () => import('./fiscal/fiscal').then((m) => m.ReportesFiscal);

export const DECLARACIONES_ROUTES: Routes = [
  {
    path: 'fiscal',
    canActivate: [roleGuard('declaraciones')],
    data: { titulo: 'Reporte de Comprobante Fiscal', modo: 'fiscal' },
    loadComponent: fiscal,
  },
  {
    path: 'aclaraciones-fiscal',
    canActivate: [roleGuard('declaraciones')],
    data: { titulo: 'Comprobante Fiscal - Aclaraciones', modo: 'aclaraciones' },
    loadComponent: fiscal,
  },
  {
    path: 'aclaraciones',
    canActivate: [roleGuard('declaraciones')],
    data: { titulo: 'Aclaraciones' },
    loadComponent: () => import('./aclaraciones/aclaraciones').then((m) => m.ReportesAclaraciones),
  },
];
