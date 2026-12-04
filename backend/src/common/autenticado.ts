import { applyDecorators, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';

// Exige sesión válida y el rol que indique @Roles(...) en cada ruta.
export const Autenticado = () =>
  applyDecorators(UseGuards(JwtAuthGuard, RolesGuard));
