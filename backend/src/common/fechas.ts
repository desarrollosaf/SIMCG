export const ZONA_MEXICO = 'America/Mexico_City';

/** Fecha de hoy (YYYY-MM-DD) en la zona horaria de México. */
export function hoyMexico(ahora: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONA_MEXICO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ahora);
}

export function sumarDias(fecha: string, dias: number): string {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const resultado = new Date(Date.UTC(anio, mes - 1, dia + dias));
  return resultado.toISOString().slice(0, 10);
}

/** Instante en que empieza el día (YYYY-MM-DD) en México; las fechas se guardan en UTC. */
export function inicioDelDiaMexico(fecha: string): Date {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  const medianocheUtc = Date.UTC(anio, mes - 1, dia);
  // Desfase de ese día («GMT-6»; antes de 2023 el horario de verano era «GMT-5»).
  const desfase = new Intl.DateTimeFormat('en-US', {
    timeZone: ZONA_MEXICO,
    timeZoneName: 'shortOffset',
  })
    .formatToParts(new Date(medianocheUtc + 6 * 3600_000))
    .find((p) => p.type === 'timeZoneName')?.value;
  const horas = Number(desfase?.replace('GMT', '') ?? -6);
  return new Date(medianocheUtc - horas * 3600_000);
}

// Indica si el año, mes (1-12) y día forman una fecha real del calendario.
export function existeEnCalendario(
  anio: number,
  mes: number,
  dia: number,
): boolean {
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    fecha.getUTCFullYear() === anio &&
    fecha.getUTCMonth() === mes - 1 &&
    fecha.getUTCDate() === dia
  );
}
