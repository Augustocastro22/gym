// Ejercicios por tiempo: cuáles son, cómo se escribe un tiempo y cuánto pide la rutina.

import type { Exercise, RoutineItem, WorkoutSet } from '../data/types';

/** 90 -> "1:30". */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// Nombres sin tildes ni mayúsculas. Solo los que casi siempre se hacen por tiempo: el resto se elige a mano.
const TIMED_NAMES =
  /^(planchas?|planks?)\b(?!.*(toque|dinamic|salto|remo|flexion))|^side plank|^(estiramientos?|elongacion(es)?|estirar|elongar)\b|isometric|^sentadilla.* pared|^wall sit|^hollow|^dead hang|^colgarse|granjero|^farmer|^(cinta|bici|bicicleta fija|eliptico|spinning|trote|trotar|correr|caminar|caminata)( en cinta)?$|^saltar (la )?(soga|cuerda)/;

export function guessTimed(name: string): boolean {
  return TIMED_NAMES.test(
    name
      .toLocaleLowerCase('es')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/-/g, ' ')
      .trim(),
  );
}

const SECONDS = 's|segs?|segundos?';
const MINUTES = 'mins?|minutos?';
const TIME = new RegExp(`\\d\\s*(?:${SECONDS}|${MINUTES})\\b|\\d:[0-5]\\d`, 'i');

/** ¿El objetivo está escrito como un tiempo? "30 seg", "1 min", "1:30". */
export function isTimeText(text: string): boolean {
  return TIME.test(text);
}

/**
 * ¿Se anota tiempo en vez de repeticiones? En orden: lo que eligió la persona, lo que dice la rutina,
 * cómo se hizo la última vez y, si no hay nada de eso, el nombre.
 */
export function isTimed(
  e: Pick<Exercise, 'id' | 'name' | 'measure'>,
  hints: { target?: Pick<RoutineItem, 'reps'>; last?: Pick<WorkoutSet, 'timed'>[] } = {},
): boolean {
  if (e.measure) return e.measure === 'tiempo';
  const { target, last } = hints;
  if (target?.reps ? isTimeText(target.reps) : last?.some((s) => s.timed)) return true;
  return isNamedTimed(e);
}

const isNamedTimed = (e: Pick<Exercise, 'id' | 'name'>) =>
  guessTimed(e.id.startsWith('seed-') ? e.id.slice('seed-'.length) : e.name);

/** Sin unidad, un número chico son minutos: nadie hace una plancha de 1 segundo. */
const MAX_BARE_MINUTES = 5;

/** Los segundos que pide la rutina, uno por serie si los da así: "30-45-60 seg" -> [30, 45, 60]; "1 min" -> [60]. */
export function targetSeconds(text: string): number[] {
  const joined = text.replace(
    new RegExp(`(\\d+)\\s*(?:${MINUTES})\\b\\.?\\s*(?:y\\s*)?(\\d+)\\s*(?:${SECONDS})\\b`, 'gi'),
    (_, m: string, s: string) => `${Number(m) * 60 + Number(s)} s`,
  );
  const unitIn = (s: string): number | null => {
    const unit = s.match(new RegExp(`\\d\\s*(${SECONDS}|${MINUTES})\\b`, 'i'))?.[1];
    return unit ? (/^m/i.test(unit) ? 60 : 1) : null;
  };
  // "30 a 45 seg": vale el primero.
  const range = joined.split(/\s+a\s+/i);
  const pieces = range.length > 1 ? [range[0]] : joined.split(/[-/,]/);
  return pieces.flatMap((p) => {
    const time = p.match(/(\d+):([0-5]\d)/);
    if (time) return [Number(time[1]) * 60 + Number(time[2])];
    const n = Number(p.match(/\d+/)?.[0]);
    if (!n) return [];
    // La unidad suele estar una sola vez, al final.
    return [n * (unitIn(p) ?? unitIn(joined) ?? (n <= MAX_BARE_MINUTES ? 60 : 1))];
  });
}

/** El objetivo de un ejercicio por tiempo, siempre con su unidad: "30" -> "30 seg". */
export function withTimeUnit(text: string): string {
  if (isTimeText(text) || !/\d/.test(text)) return text;
  return `${text} ${Number(text.match(/\d+/)![0]) <= MAX_BARE_MINUTES ? 'min' : 'seg'}`;
}

/**
 * El tiempo que pide la rutina, con su unidad, o vacío si no pide uno. Sin unidad solo vale en los que son por tiempo
 * por su nombre ("Plancha 3x30"): en uno que se pasó a tiempo a mano, "3x10" eran repeticiones.
 */
export function timeGoal(e: Pick<Exercise, 'id' | 'name'>, reps: string): string {
  return isTimeText(reps) ? reps : isNamedTimed(e) ? withTimeUnit(reps) : '';
}

/** De a cuántos segundos suman y restan los botones. En los largos (bici, cinta), de a un minuto. */
export function timeStep(seconds: number): number {
  return seconds >= 300 ? 60 : 15;
}

/** Suma o resta un paso y cae en un número redondo: 20 -> 30 o 15. No baja de un paso; menos que eso se escribe. */
export function bumpTime(seconds: number, direction: 1 | -1): number {
  const step = timeStep(seconds);
  if (direction > 0) return (Math.floor(seconds / step) + 1) * step;
  return Math.max(Math.min(seconds, step), (Math.ceil(seconds / step) - 1) * step);
}
