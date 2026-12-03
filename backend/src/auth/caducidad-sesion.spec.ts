import { segundosHastaCierreSemanal } from './caducidad-sesion';

const cierre = { dia: 5, hora: 22, zona: 'America/Mexico_City' };
const HORA = 3600;
const DIA = 24 * HORA;

// Ciudad de México está en UTC-6 todo el año (sin horario de verano desde 2022).
const mx = (iso: string) => new Date(`${iso}-06:00`);

describe('segundosHastaCierreSemanal', () => {
  it('lunes 9:00 caduca el viernes 22:00 de la misma semana', () => {
    // Lunes 2026-11-30 9:00 -> viernes 2026-12-04 22:00 = 4 días + 13 h.
    expect(segundosHastaCierreSemanal(mx('2026-11-30T09:00:00'), cierre)).toBe(
      4 * DIA + 13 * HORA,
    );
  });

  it('viernes 21:00 caduca en 1 hora', () => {
    expect(segundosHastaCierreSemanal(mx('2026-12-04T21:00:00'), cierre)).toBe(
      HORA,
    );
  });

  it('viernes 22:30 caduca el viernes siguiente', () => {
    expect(segundosHastaCierreSemanal(mx('2026-12-04T22:30:00'), cierre)).toBe(
      7 * DIA - 30 * 60,
    );
  });

  it('domingo caduca el viernes siguiente', () => {
    // Domingo 2026-12-06 12:00 -> viernes 2026-12-11 22:00 = 5 días + 10 h.
    expect(segundosHastaCierreSemanal(mx('2026-12-06T12:00:00'), cierre)).toBe(
      5 * DIA + 10 * HORA,
    );
  });

  it('usa la zona horaria y no la del servidor', () => {
    // Sábado 2026-12-05 03:00 UTC es viernes 21:00 en Ciudad de México.
    expect(
      segundosHastaCierreSemanal(new Date('2026-12-05T03:00:00Z'), cierre),
    ).toBe(HORA);
  });
});
