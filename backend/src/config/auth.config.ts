import { registerAs } from '@nestjs/config';

export default registerAs('auth', () => ({
  jwtSecret: process.env.JWT_SECRET,
  // La sesión caduca cada semana: día (0 = domingo ... 5 = viernes), hora y zona.
  jwtCaducaDia: parseInt(process.env.JWT_CADUCA_DIA ?? '5', 10),
  jwtCaducaHora: parseInt(process.env.JWT_CADUCA_HORA ?? '22', 10),
  jwtZonaHoraria: process.env.JWT_ZONA_HORARIA ?? 'America/Mexico_City',
}));
