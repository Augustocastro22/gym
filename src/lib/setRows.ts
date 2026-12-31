// Renglones de la tabla de series: las ya hechas y las que faltan, con lo que se sugiere en cada una.

import { KG_PER_LB, toKg, unitOf, type Load, type Unit } from '../data/equipment';
import type { RoutineItem, WorkoutSet } from '../data/types';
import { isTimeText, targetSeconds } from './duration';
import { firstReps } from './routineText';
import { formatCount, formatLoad, formatWeight } from './stats';

/** Lo que se escribió en una serie que todavía no se tildó. */
export interface Draft {
  weight?: string;
  reps?: string;
  seconds?: string; // aparte de las repeticiones, por si se cambia lo que se cuenta
}

export interface SetRow {
  set?: WorkoutSet; // si está, la serie ya se hizo
  removed?: boolean; // se sacó con la cruz: no se muestra, pero los demás renglones conservan su lugar
  previous?: WorkoutSet; // la misma serie, la última vez
  weight: string;
  reps: string; // segundos, si es por tiempo
  typed?: { weight: boolean; reps: boolean }; // escrito a mano y todavía sin tildar
}

const DEFAULT_SETS = 4;
const DEFAULT_REPS = 10;
const DEFAULT_SECONDS = 30;

/** Repeticiones objetivo de cada serie, si la rutina las da una por una ("12-10-8-6"). */
export function repsPerSet(target?: Pick<RoutineItem, 'reps'>): number[] {
  if (!target?.reps || /\ba\b/.test(target.reps)) return [];
  const nums = target.reps.split(/[-/,]/).map((n) => parseInt(n, 10));
  return nums.length > 1 && nums.every(Number.isFinite) ? nums : [];
}

export function targetText(t: Pick<RoutineItem, 'sets' | 'reps'>): string {
  if (t.sets && t.reps) return `${t.sets} × ${t.reps}`;
  if (t.sets) return `${t.sets} series`;
  return t.reps && !isTimeText(t.reps) ? `${t.reps} repeticiones` : t.reps;
}

/** El peso de otra serie, en la unidad en que se anota ahora. Vacío si no se puede pasar, como de un lado al total. */
export function suggestWeight(from: { weight: number; unit?: Unit; load?: Load } | undefined, unit: Unit, load?: Load): string {
  if (!from || (load && from.load && from.load !== load)) return '';
  const fromUnit = unitOf(from);
  if (fromUnit === unit) return formatWeight(from.weight);
  if (fromUnit === 'ladrillos' || unit === 'ladrillos') return '';
  return String(Math.round(unit === 'lb' ? from.weight / KG_PER_LB : toKg(from.weight, fromUnit)));
}

export const LOAD_TAG: Record<Load, string> = { lado: '/lado', total: ' total' };

/** "20 × 10", con la unidad solo si no es la que se usa ahora. Sin unidad (ejercicio sin peso), "10". Por tiempo, "0:30". */
export function previousText(set: WorkoutSet, unit: Unit | null, load?: Load): string {
  if (set.weight === 0 && (unit === null || set.timed)) return formatCount(set);
  const weight = unitOf(set) === unit ? formatWeight(set.weight) : formatLoad(set.weight, unitOf(set));
  const other = load && set.load && set.load !== load ? LOAD_TAG[set.load] : ''; // se anotó de la otra manera
  return `${weight}${other} × ${formatCount(set)}`;
}

/** Cuántas series se muestran: las de la rutina o, si no dice, las de la última vez. */
export function plannedSets(target: RoutineItem | undefined, last: WorkoutSet[]): number {
  return target?.sets ?? (last.length || DEFAULT_SETS);
}

/** Cada serie hecha, en su renglón (`order`). Si dos dicen el mismo, por venir de otro celular, la segunda va al siguiente libre. */
export function placeSets(sets: WorkoutSet[]): (WorkoutSet | undefined)[] {
  const placed: (WorkoutSet | undefined)[] = [];
  for (const s of [...sets].sort((a, b) => a.order - b.order)) {
    let row = Math.max(0, s.order - 1);
    while (placed[row]) row++;
    placed[row] = s;
  }
  return Array.from(placed);
}

/**
 * Cada renglón vale por sí mismo: lo que se escribe o se hace en uno no cambia a los demás.
 * Lo que se sugiere es la misma serie de la última vez. Si el ejercicio es nuevo no hay de dónde sacarlo:
 * solo la serie que sigue toma lo de la anterior ya hecha.
 * Con `timed`, los números son segundos: no se sugieren a partir de repeticiones, ni al revés.
 */
export function buildRows(o: {
  sets: WorkoutSet[];
  last: WorkoutSet[];
  target?: RoutineItem;
  count: number;
  unit: Unit;
  drafts: Record<number, Draft>;
  timed?: boolean;
  load?: Load;
  removed?: number[];
}): SetRow[] {
  const timed = !!o.timed;
  const placed = placeSets(o.sets);
  const times = timed ? targetSeconds(o.target?.reps ?? '') : [];
  const perSet = !timed ? repsPerSet(o.target) : times.length > 1 ? times : [];
  const usual = timed ? times[0] : o.target ? firstReps(o.target.reps) : null;
  const countOf = (s?: WorkoutSet) => (s && !!s.timed === timed ? s.reps : undefined);
  const removed = removedOf(o.removed, o.sets);
  let next = 0;
  while (placed[next] || removed.includes(next)) next++;
  return Array.from({ length: Math.max(o.count, placed.length) }, (_, i) => {
    const set = placed[i];
    const previous = o.last[i];
    if (set) return { set, previous, weight: formatWeight(set.weight), reps: String(set.reps) };
    const draft = o.drafts[i] ?? {}; // uno que se borró y quedó vacío vuelve a lo sugerido
    const written = timed ? draft.seconds : draft.reps;
    const before = i === next ? placed.slice(0, i).filter(Boolean).pop() : undefined;
    return {
      previous,
      removed: removed.includes(i),
      typed: { weight: !!draft.weight, reps: !!written },
      weight: draft.weight || suggestWeight(previous ?? o.last[o.last.length - 1] ?? before, o.unit, o.load),
      reps: written || String(perSet[i] ?? countOf(previous) ?? usual ?? countOf(before) ?? (timed ? DEFAULT_SECONDS : DEFAULT_REPS)),
    };
  });
}

/** Los renglones que se sacaron. Si después llegó una serie en uno (de otro celular), ese vuelve. */
export function removedOf(removed: number[] | undefined, sets: WorkoutSet[]): number[] {
  if (!removed?.length) return [];
  const placed = placeSets(sets);
  return removed.filter((i) => !placed[i]);
}

/** Cuántas series quedan previstas, sin las que se sacaron. Nunca menos que las hechas. */
export function plannedWithout(planned: number, removed: number[] | undefined, sets: WorkoutSet[]): number {
  return Math.max(sets.length, planned - removedOf(removed, sets).filter((i) => i < planned).length);
}

/** Ejercicios en orden, con los intercalados juntos en el lugar del primero. */
export function groupBlocks(order: string[], supersets: string[][] = []): string[][] {
  const blocks: string[][] = [];
  const placed = new Set<string>();
  for (const id of order) {
    if (placed.has(id)) continue;
    const group = supersets.find((g) => g.includes(id))?.filter((x) => order.includes(x) && !placed.has(x));
    const block = group && group.length > 1 ? group : [id];
    block.forEach((x) => placed.add(x));
    blocks.push(block);
  }
  return blocks;
}

/**
 * Qué ejercicio toca después de `from`: el mismo (o los intercalados con él) si le faltan series, y si no
 * el próximo sin empezar. Uno empezado que se dejó con menos series no se vuelve a ofrecer.
 */
export function nextExercise(
  blocks: string[][],
  from: string | undefined,
  count: (id: string) => number,
  missing: (id: string) => boolean,
): string | undefined {
  const at = blocks.findIndex((b) => from !== undefined && b.includes(from));
  const fresh = (id: string) => count(id) === 0;
  return blocks[at]?.find(missing) ?? blocks.slice(at + 1).flat().find(fresh) ?? blocks.flat().find(fresh);
}

/** Al intercalar: a qué ejercicio del grupo le toca, o null si ya se completó la vuelta (y se descansa). */
export function nextInSuperset(block: string[], current: string, count: (id: string) => number, planned: (id: string) => number): string | null {
  const start = block.indexOf(current);
  for (let i = 1; i < block.length; i++) {
    const id = block[(start + i) % block.length];
    if (count(id) < planned(id) && count(id) < count(current)) return id;
  }
  return null;
}
