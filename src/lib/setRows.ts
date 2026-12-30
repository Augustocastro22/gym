// Renglones de la tabla de series: las ya hechas y las que faltan, con lo que se sugiere en cada una.

import { KG_PER_LB, toKg, unitOf, type Unit } from '../data/equipment';
import type { RoutineItem, WorkoutSet } from '../data/types';
import { firstReps } from './routineText';
import { formatLoad, formatWeight } from './stats';

/** Lo que se escribió en una serie que todavía no se tildó. */
export interface Draft {
  weight?: string;
  reps?: string;
}

export interface SetRow {
  set?: WorkoutSet; // si está, la serie ya se hizo
  previous?: WorkoutSet; // la misma serie, la última vez
  weight: string;
  reps: string;
}

const DEFAULT_SETS = 4;

/** Repeticiones objetivo de cada serie, si la rutina las da una por una ("12-10-8-6"). */
export function repsPerSet(target?: Pick<RoutineItem, 'reps'>): number[] {
  if (!target?.reps || /\ba\b/.test(target.reps)) return [];
  const nums = target.reps.split(/[-/,]/).map((n) => parseInt(n, 10));
  return nums.length > 1 && nums.every(Number.isFinite) ? nums : [];
}

export function targetText(t: RoutineItem): string {
  if (t.sets && t.reps) return `${t.sets} × ${t.reps}`;
  if (t.sets) return `${t.sets} series`;
  return t.reps ? `${t.reps} repeticiones` : '';
}

/** El peso de otra serie, en la unidad en que se anota ahora. Vacío si no se puede pasar. */
export function suggestWeight(from: { weight: number; unit?: Unit } | undefined, unit: Unit): string {
  if (!from) return '';
  const fromUnit = unitOf(from);
  if (fromUnit === unit) return formatWeight(from.weight);
  if (fromUnit === 'ladrillos' || unit === 'ladrillos') return '';
  return String(Math.round(unit === 'lb' ? from.weight / KG_PER_LB : toKg(from.weight, fromUnit)));
}

/** "20 × 10", con la unidad solo si no es la que se usa ahora. Sin unidad (ejercicio sin peso), "10". */
export function previousText(set: WorkoutSet, unit: Unit | null): string {
  if (unit === null && set.weight === 0) return String(set.reps);
  const load = unitOf(set) === unit ? formatWeight(set.weight) : formatLoad(set.weight, unitOf(set));
  return `${load} × ${set.reps}`;
}

/** Cuántas series se muestran: las de la rutina o, si no dice, las de la última vez. */
export function plannedSets(target: RoutineItem | undefined, last: WorkoutSet[]): number {
  return target?.sets ?? (last.length || DEFAULT_SETS);
}

export function buildRows(o: {
  sets: WorkoutSet[];
  last: WorkoutSet[];
  target?: RoutineItem;
  count: number;
  unit: Unit;
  drafts: Record<number, Draft>;
}): SetRow[] {
  const rows: SetRow[] = [];
  const perSet = repsPerSet(o.target);
  const usual = o.target ? firstReps(o.target.reps) : null;
  let weightToday: string | undefined; // si hoy se cambió el peso, sigue en las series que faltan
  let repsToday: string | undefined;
  for (let i = 0; i < Math.max(o.count, o.sets.length); i++) {
    const set = o.sets[i];
    const previous = o.last[i];
    if (set) {
      rows.push({ set, previous, weight: formatWeight(set.weight), reps: String(set.reps) });
      weightToday = suggestWeight(set, o.unit) || weightToday;
      repsToday = String(set.reps);
      continue;
    }
    const draft = o.drafts[i] ?? {};
    weightToday = draft.weight ?? weightToday;
    rows.push({
      previous,
      weight: weightToday ?? suggestWeight(previous ?? o.last[o.last.length - 1], o.unit),
      reps: draft.reps ?? String(perSet[i] ?? previous?.reps ?? usual ?? repsToday ?? 10),
    });
  }
  return rows;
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
