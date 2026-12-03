export interface CierreSemanal {
  /** Día de la semana: 0 = domingo ... 5 = viernes. */
  dia: number;
  /** Hora del cierre (0-23) en la zona indicada. */
  hora: number;
  /** Zona horaria IANA, p. ej. America/Mexico_City. */
  zona: string;
}

const DIAS: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

/**
 * Segundos desde `ahora` hasta el siguiente cierre semanal (día y hora en la
 * zona dada). Si el cierre de esta semana ya pasó, cuenta hasta el de la
 * semana siguiente.
 */
export function segundosHastaCierreSemanal(
  ahora: Date,
  { dia, hora, zona }: CierreSemanal,
): number {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: zona,
    hourCycle: 'h23',
    weekday: 'short',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(ahora);
  const valor = (tipo: string) =>
    partes.find((p) => p.type === tipo)?.value ?? '';

  const anio = Number(valor('year'));
  const mes = Number(valor('month')) - 1;
  const diaMes = Number(valor('day'));
  const diaSemana = DIAS[valor('weekday')];

  // Se trabaja con la hora de pared de la zona, representada como UTC.
  const actual = Date.UTC(
    anio,
    mes,
    diaMes,
    Number(valor('hour')),
    Number(valor('minute')),
    Number(valor('second')),
  );
  const diasFaltantes = (dia - diaSemana + 7) % 7;
  let cierre = Date.UTC(anio, mes, diaMes + diasFaltantes, hora, 0, 0);
  if (cierre <= actual) {
    cierre = Date.UTC(anio, mes, diaMes + diasFaltantes + 7, hora, 0, 0);
  }

  return Math.round((cierre - actual) / 1000);
}
