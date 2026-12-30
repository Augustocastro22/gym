// Cálculos sobre las series: volumen, resumen en texto e historial por día.

import { unitOf, type Unit } from '../data/equipment';

export interface SetLike {
  date: string;
  order: number;
  weight: number;
  unit?: Unit;
  reps: number;
}

/** Suma de peso × repeticiones de todas las series. */
export function volume(sets: Pick<SetLike, 'weight' | 'reps'>[]): number {
  return sets.reduce((total, s) => total + s.weight * s.reps, 0);
}

export function formatWeight(kg: number): string {
  return Number.isInteger(kg) ? String(kg) : kg.toFixed(2).replace(/0+$/, '').replace('.', ',');
}

/** "40 kg", "8 ladrillos", "1 ladrillo". */
export function formatLoad(weight: number, unit: Unit): string {
  return `${formatWeight(weight)} ${unit === 'ladrillos' && weight === 1 ? 'ladrillo' : unit}`;
}

/** La unidad de todas las series, o null si hay mezcladas. */
function commonUnit(sets: { unit?: Unit }[]): Unit | null {
  const unit = unitOf(sets[0]);
  return sets.every((s) => unitOf(s) === unit) ? unit : null;
}

/**
 * Resumen de las series de un ejercicio en un día.
 * Mismo peso en todas: "40 kg × 10 / 10 / 8 / 6".
 * Pesos distintos: "40×10 / 40×10 / 35×8 kg". Igual con ladrillos.
 */
export function summarizeSets(sets: Pick<SetLike, 'weight' | 'unit' | 'reps' | 'order'>[]): string {
  if (sets.length === 0) return '';
  const sorted = [...sets].sort((a, b) => a.order - b.order);
  const unit = commonUnit(sorted);
  if (!unit) return sorted.map((s) => `${formatLoad(s.weight, unitOf(s))} × ${s.reps}`).join(' / ');
  const sameWeight = sorted.every((s) => s.weight === sorted[0].weight);
  if (sameWeight) {
    return `${formatLoad(sorted[0].weight, unit)} × ${sorted.map((s) => s.reps).join(' / ')}`;
  }
  return `${sorted.map((s) => `${formatWeight(s.weight)}×${s.reps}`).join(' / ')} ${unit}`;
}

export interface DaySummary<T extends SetLike> {
  date: string;
  sets: T[];
  volume: number;
  unit: Unit | null; // null si ese día hay kg y ladrillos: el volumen no se puede sumar
  maxWeight: number;
}

/** Agrupa las series por día, del más nuevo al más viejo. */
export function groupByDate<T extends SetLike>(sets: T[]): DaySummary<T>[] {
  const byDate = new Map<string, T[]>();
  for (const s of sets) {
    const list = byDate.get(s.date) ?? [];
    list.push(s);
    byDate.set(s.date, list);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .map(([date, list]) => {
      const sorted = list.sort((a, b) => a.order - b.order);
      return {
        date,
        sets: sorted,
        volume: volume(sorted),
        unit: commonUnit(sorted),
        maxWeight: Math.max(...sorted.map((s) => s.weight)),
      };
    });
}
