// Fechas locales en formato 'YYYY-MM-DD'. La semana va de lunes a domingo.

const DAY_NAMES = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
export const WEEK_LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export function toLocalDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseLocalDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function today(): string {
  return toLocalDate(new Date());
}

export function addDays(s: string, days: number): string {
  const d = parseLocalDate(s);
  d.setDate(d.getDate() + days);
  return toLocalDate(d);
}

/** Lunes de la semana de la fecha dada. */
export function weekStart(s: string): string {
  const d = parseLocalDate(s);
  const offset = (d.getDay() + 6) % 7; // lunes = 0
  return addDays(s, -offset);
}

/** Las 7 fechas de la semana que empieza en `start` (lunes a domingo). */
export function weekDates(start: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/** "mié 17/12" */
export function formatShort(s: string): string {
  const d = parseLocalDate(s);
  return `${DAY_NAMES[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`;
}

/** "17/12" */
export function formatDayMonth(s: string): string {
  const d = parseLocalDate(s);
  return `${d.getDate()}/${d.getMonth() + 1}`;
}

/** "Ayer, mar 29/12" o "lun 28/12". */
export function formatPastDay(s: string, todayDate: string): string {
  return s === addDays(todayDate, -1) ? `Ayer, ${formatShort(s)}` : formatShort(s);
}

/** Segundos de descanso: "45 s", "2 min", "1:45 min". */
export function formatRest(seconds: number): string {
  if (seconds < 120 && seconds !== 60) return `${seconds} s`;
  const rest = seconds % 60;
  return `${Math.floor(seconds / 60)}${rest ? `:${String(rest).padStart(2, '0')}` : ''} min`;
}

const LIVE_MS = 3 * 60 * 60 * 1000;

/**
 * Si el entrenamiento se está haciendo ahora: el de hoy, o el que empezó anoche y pasó la medianoche.
 * Los de otros días se cargan de memoria, sin descanso entre series.
 */
export function isLive(workout: { date: string; createdAt: string }, lastSetAt: string | undefined, now: Date): boolean {
  if (workout.date === toLocalDate(now)) return true;
  if (toLocalDate(new Date(workout.createdAt)) !== workout.date) return false; // se cargó otro día
  return now.getTime() - Date.parse(lastSetAt ?? workout.createdAt) < LIVE_MS;
}

export function daysBetween(from: string, to: string): number {
  const ms = parseLocalDate(to).getTime() - parseLocalDate(from).getTime();
  return Math.round(ms / 86_400_000);
}
