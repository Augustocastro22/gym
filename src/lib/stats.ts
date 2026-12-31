// Cálculos sobre las series: volumen, resumen en texto e historial por día.

import { barKg, kgOf, unitOf, type Unit, type Weighed } from '../data/equipment';
import { clock } from './duration';

/** Las de un ejercicio con barra o discos, ya pasadas por withLoads(). */
export interface SetLike extends Weighed {
  date: string;
  order: number;
  reps: number; // segundos, si es por tiempo
  timed?: 1;
}

/** Lo que se hizo en una serie: "10" repeticiones o "0:30". */
export const formatCount = (s: { reps: number; timed?: 1 }) => (s.timed ? clock(s.reps) : String(s.reps));

/** Suma de peso × repeticiones, con los números tal cual se anotaron. */
export function volume(sets: Pick<SetLike, 'weight' | 'reps'>[]): number {
  return sets.reduce((total, s) => total + s.weight * s.reps, 0);
}

export function formatWeight(kg: number): string {
  return Number.isInteger(kg) ? String(kg) : kg.toFixed(2).replace(/0+$/, '').replace('.', ',');
}

/** Kilos que salen de una cuenta, con un decimal: 90 lb son "40,8". */
export function formatKg(kg: number): string {
  return formatWeight(Math.round(kg * 10) / 10);
}

/** "40 kg", "90 lb", "8 ladrillos", "1 ladrillo". */
export function formatLoad(weight: number, unit: Unit): string {
  return `${formatWeight(weight)} ${unit === 'ladrillos' && weight === 1 ? 'ladrillo' : unit}`;
}

/** Series en las que se anotaron solo las repeticiones. La barra sola (0 por lado) sí es peso. */
const noWeight = (sets: Weighed[]) => sets.length > 0 && sets.every((s) => s.weight === 0 && barKg(s) === 0);
const totalReps = (sets: { reps: number }[]) => sets.reduce((t, s) => t + s.reps, 0);

const side = (s: Weighed) => (s.load === 'lado' && unitOf(s) !== 'ladrillos' ? ' por lado' : '');
const loadText = (s: Weighed) => formatLoad(s.weight, unitOf(s)) + side(s);

/** "kg", "kg por lado": la de todas las series, o null si hay mezcladas. */
function commonUnit(sets: Weighed[]): string | null {
  const [unit, ...others] = new Set(sets.map((s) => unitOf(s) + side(s)));
  return others.length === 0 ? unit : null;
}

/**
 * Resumen de las series de un ejercicio en un día.
 * Mismo peso en todas: "40 kg × 10 / 10 / 8 / 6".
 * Si se anotó un lado: "20 kg por lado × 10 / 10".
 * Pesos distintos: "40×10 / 40×10 / 35×8 kg". Igual con ladrillos.
 * Sin peso: "10 / 10". Por tiempo: "0:30 / 0:45".
 */
export function summarizeSets(sets: Omit<SetLike, 'date'>[]): string {
  if (sets.length === 0) return '';
  const sorted = [...sets].sort((a, b) => a.order - b.order);
  if (noWeight(sorted)) return sorted.map(formatCount).join(' / ');
  const unit = commonUnit(sorted);
  if (!unit) return sorted.map((s) => `${loadText(s)} × ${formatCount(s)}`).join(' / ');
  const sameWeight = sorted.every((s) => s.weight === sorted[0].weight);
  if (sameWeight) {
    return `${loadText(sorted[0])} × ${sorted.map(formatCount).join(' / ')}`;
  }
  return `${sorted.map((s) => `${formatWeight(s.weight)}×${formatCount(s)}`).join(' / ')} ${unit}`;
}

/**
 * A cuántos kilos equivalen series anotadas en libras, en ladrillos o por lado: "40,8 kg", "36,3 a 40,8 kg".
 * Vacío si ya están en kilos o si no se sabe cuánto pesa cada ladrillo.
 */
export function kgEquivalent(sets: Weighed[]): string {
  if (noWeight(sets) || sets.every((s) => unitOf(s) === 'kg' && s.load !== 'lado')) return '';
  const kg = sets.map(kgOf).filter((v) => v !== null);
  if (kg.length < sets.length) return '';
  const min = formatKg(Math.min(...kg));
  const max = formatKg(Math.max(...kg));
  return min === max ? `${min} kg` : `${min} a ${max} kg`;
}

/**
 * Volumen de un grupo de series: en kilos si se conocen los de todas (las libras se pasan),
 * en ladrillos si son todas de ladrillos, o null si no se pueden sumar. Sin peso, son las repeticiones.
 * Por tiempo son los segundos, lleve peso o no.
 */
function totalVolume(sets: SetLike[]): Pick<DaySummary<SetLike>, 'volume' | 'unit'> | null {
  if (sets.every((s) => s.timed)) return { volume: totalReps(sets), unit: 'segundos' };
  if (sets.some((s) => s.timed)) return null;
  if (noWeight(sets)) return { volume: totalReps(sets), unit: 'repeticiones' };
  const kg = sets.map(kgOf);
  if (kg.every((v) => v !== null)) return { volume: sets.reduce((t, s, i) => t + kg[i]! * s.reps, 0), unit: 'kg' };
  if (sets.every((s) => unitOf(s) === 'ladrillos')) return { volume: volume(sets), unit: 'ladrillos' };
  return null;
}

export interface VolumeSeries {
  unit: 'kg' | 'ladrillos';
  points: { date: string; value: number }[]; // del día más viejo al más nuevo
  left: number; // series que no entran porque no se pueden comparar con las demás
}

/**
 * Volumen por día para el gráfico, siempre en una sola unidad.
 * Si se conocen los kilos de todas las series, va en kilos; si no, en lo que se anota el ejercicio.
 */
export function volumeByDay(sets: SetLike[], exerciseUnit: Unit): VolumeSeries {
  const allKg = sets.every((s) => kgOf(s) !== null);
  const unit = !allKg && exerciseUnit === 'ladrillos' ? 'ladrillos' : 'kg';
  const value = (s: SetLike) => (unit === 'kg' ? kgOf(s) : unitOf(s) === 'ladrillos' ? s.weight : null);
  const byDate = new Map<string, number>();
  let left = 0;
  for (const s of sets) {
    const v = value(s);
    if (v === null) left++;
    else byDate.set(s.date, (byDate.get(s.date) ?? 0) + v * s.reps);
  }
  const points = [...byDate].map(([date, v]) => ({ date, value: v })).sort((a, b) => (a.date < b.date ? -1 : 1));
  return { unit, points, left };
}

/** Segundos por día, para el gráfico de los ejercicios por tiempo. */
export function timeByDay(sets: SetLike[]): VolumeSeries['points'] {
  return groupByDate(sets.filter((s) => s.timed))
    .map((d) => ({ date: d.date, value: d.volume }))
    .reverse();
}

export interface DaySummary<T extends SetLike> {
  date: string;
  sets: T[];
  volume: number;
  unit: 'kg' | 'ladrillos' | 'repeticiones' | 'segundos' | null; // del volumen; null si ese día no se puede sumar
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
        ...(totalVolume(sorted) ?? { volume: 0, unit: null }),
      };
    });
}
