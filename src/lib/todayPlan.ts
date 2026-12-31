// Qué ejercicios se hacen en un entrenamiento: los de la rutina con lo que se cambió o se quitó solo ese día.
// La rutina no se toca: los cambios van en el entrenamiento (`swaps` y `skipped`).

import type { Exercise, RoutineItem, Workout } from '../data/types';
import { isTimed, isTimeText } from './duration';

type Changes = Pick<Workout, 'swaps' | 'skipped' | 'supersets'>;

export interface TodayPlan {
  order: string[]; // ejercicios a mostrar, en orden
  targets: Map<string, RoutineItem>; // objetivo de los que vienen de la rutina
  insteadOf: Map<string, string>; // reemplazo -> el que estaba
}

/** El ejercicio y los que lo fueron reemplazando: [prensa, hack, sentadilla]. */
function chainFrom(id: string, swaps: Record<string, string>): string[] {
  const chain = [id];
  for (let next = swaps[id]; next && !chain.includes(next); next = swaps[next]) chain.push(next);
  return chain;
}

/** Las de las series que se hicieron antes de cambiarlo: "12-10". */
function repsUntil(reps: string, done: number): string {
  return isTimeText(reps) ? reps : reps.split('-').slice(0, done).join('-');
}

/**
 * Los de la rutina en su lugar (o el que los reemplaza), después los que ya tienen series y después los agregados.
 * Si se cambió uno con series hechas, quedan los dos: el primero con lo que se hizo y el otro con el objetivo entero
 * (el que quiere hacer menos deja series sin tildar).
 */
export function planToday(o: {
  items: RoutineItem[];
  changes: Changes;
  done: string[]; // el ejercicio de cada serie hecha
  added: string[];
  byId: Map<string, Exercise>;
}): TodayPlan {
  const { swaps = {}, skipped = [] } = o.changes;
  const order: string[] = [];
  const targets = new Map<string, RoutineItem>();
  const insteadOf = new Map<string, string>();
  const count = (id: string) => o.done.filter((x) => x === id).length;

  const place = (base: string, item?: RoutineItem) => {
    const chain = chainFrom(base, swaps).filter((id) => o.byId.has(id));
    chain.forEach((id, i) => {
      const last = i === chain.length - 1;
      const n = count(id);
      if (order.includes(id) || (n === 0 && (!last || skipped.includes(id)))) return;
      order.push(id);
      if (i > 0) insteadOf.set(id, chain[i - 1]);
      if (item) {
        const original = o.byId.get(item.exerciseId);
        const exercise = o.byId.get(id)!;
        // "30 seg" no sirve de objetivo para uno de repeticiones, ni al revés.
        const comparable = id === item.exerciseId || !original || isTimed(original, { target: item }) === isTimed(exercise);
        targets.set(id, {
          exerciseId: id,
          sets: last ? item.sets : n,
          reps: !comparable ? '' : last ? item.reps : repsUntil(item.reps, n),
        });
      }
    });
  };

  for (const item of o.items) place(item.exerciseId, item);
  for (const id of o.done) place(id);
  for (const id of o.added) if (!order.includes(id) && o.byId.has(id)) order.push(id);
  return { order, targets, insteadOf };
}

/** Cambia un ejercicio por otro. Si `to` es uno que ya se había cambiado por este, se deshace el cambio. */
export function swapExercise(changes: Changes, from: string, to: string): Changes {
  const swaps = { ...changes.swaps };
  const goingBack = chainFrom(to, swaps).includes(from);
  delete swaps[to];
  if (!goingBack) swaps[from] = to;
  return {
    swaps,
    skipped: (changes.skipped ?? []).filter((x) => x !== to),
    supersets: changes.supersets?.map((g) => g.map((x) => (x === from ? to : x))),
  };
}

export function skipExercise(changes: Changes, id: string): Changes {
  return {
    skipped: [...new Set([...(changes.skipped ?? []), id])],
    supersets: changes.supersets?.map((g) => g.filter((x) => x !== id)).filter((g) => g.length > 1),
  };
}

/** Los que no se ofrecen al cambiar `from`: los que ya están, y los que otro reemplazó. */
export function notForSwap(changes: Changes, order: string[], from: string): string[] {
  const swaps = changes.swaps ?? {};
  return [...order, ...Object.keys(swaps).filter((id) => !chainFrom(id, swaps).includes(from))];
}
