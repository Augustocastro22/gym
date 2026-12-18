// Cálculos sobre las series: volumen, resumen en texto e historial por día.

export interface SetLike {
  date: string;
  order: number;
  weight: number;
  reps: number;
}

/** Suma de peso × repeticiones de todas las series. */
export function volume(sets: Pick<SetLike, 'weight' | 'reps'>[]): number {
  return sets.reduce((total, s) => total + s.weight * s.reps, 0);
}

export function formatWeight(kg: number): string {
  return Number.isInteger(kg) ? String(kg) : kg.toFixed(2).replace(/0+$/, '').replace('.', ',');
}

/**
 * Resumen de las series de un ejercicio en un día.
 * Mismo peso en todas: "40 kg × 10 / 10 / 8 / 6".
 * Pesos distintos: "40×10 / 40×10 / 35×8 kg".
 */
export function summarizeSets(sets: Pick<SetLike, 'weight' | 'reps' | 'order'>[]): string {
  if (sets.length === 0) return '';
  const sorted = [...sets].sort((a, b) => a.order - b.order);
  const sameWeight = sorted.every((s) => s.weight === sorted[0].weight);
  if (sameWeight) {
    return `${formatWeight(sorted[0].weight)} kg × ${sorted.map((s) => s.reps).join(' / ')}`;
  }
  return `${sorted.map((s) => `${formatWeight(s.weight)}×${s.reps}`).join(' / ')} kg`;
}

export interface DaySummary<T extends SetLike> {
  date: string;
  sets: T[];
  volume: number;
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
        maxWeight: Math.max(...sorted.map((s) => s.weight)),
      };
    });
}
