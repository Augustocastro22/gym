import { describe, expect, it } from 'vitest';
import type { WorkoutSet } from '../data/types';
import { buildRows, groupBlocks, nextExercise, nextInSuperset, previousText } from './setRows';

const set = (order: number, weight: number, reps: number, more: Partial<WorkoutSet> = {}): WorkoutSet => ({
  id: `s${order}`, createdAt: '', updatedAt: '', deleted: 0, workoutId: 'w', exerciseId: 'e', date: '2026-12-30', order, weight, reps, ...more,
});
const values = (rows: { weight: string; reps: string }[]) => rows.map((r) => `${r.weight}×${r.reps}`);

describe('tabla de series', () => {
  const last = [set(1, 20, 10), set(2, 20, 9), set(3, 17.5, 8)];

  it('sugiere cada serie de la última vez', () => {
    expect(values(buildRows({ sets: [], last, count: 4, unit: 'kg', drafts: {} }))).toEqual(['20×10', '20×9', '17,5×8', '17,5×10']);
  });

  it('las repeticiones de la rutina mandan sobre las de la última vez', () => {
    const target = { exerciseId: 'e', sets: 4, reps: '12-10-8-6' };
    expect(values(buildRows({ sets: [], last, target, count: 4, unit: 'kg', drafts: {} }))).toEqual(['20×12', '20×10', '17,5×8', '17,5×6']);
  });

  it('el peso que se cambia hoy sigue en las que faltan', () => {
    expect(values(buildRows({ sets: [set(1, 25, 10)], last, count: 3, unit: 'kg', drafts: {} }))).toEqual(['25×10', '25×9', '25×8']);
    expect(values(buildRows({ sets: [], last, count: 3, unit: 'kg', drafts: { 1: { weight: '30' } } }))).toEqual(['20×10', '30×9', '30×8']);
  });

  it('pasa kilos a libras, pero nunca a ladrillos', () => {
    expect(buildRows({ sets: [], last, count: 1, unit: 'lb', drafts: {} })[0].weight).toBe('44');
    expect(buildRows({ sets: [], last, count: 1, unit: 'ladrillos', drafts: {} })[0].weight).toBe('');
    expect(previousText(last[0], 'kg')).toBe('20 × 10');
    expect(previousText(last[0], 'lb')).toBe('20 kg × 10');
    expect(previousText(set(1, 0, 10), null)).toBe('10');
    expect(previousText(last[0], null)).toBe('20 kg × 10');
  });
});

describe('qué ejercicio toca', () => {
  const next = (blocks: string[][], from: string | undefined, done: Record<string, number>) =>
    nextExercise(blocks, from, (x) => done[x] ?? 0, (x) => (done[x] ?? 0) < 4);
  const blocks = [['a'], ['b'], ['c']];

  it('sigue el mismo hasta completar las series, y después el próximo', () => {
    expect(next(blocks, undefined, {})).toBe('a');
    expect(next(blocks, 'a', { a: 2 })).toBe('a');
    expect(next(blocks, 'a', { a: 4 })).toBe('b');
  });

  it('no vuelve a uno que se dejó con menos series', () => {
    expect(next(blocks, 'c', { a: 3, b: 4, c: 4 })).toBeUndefined();
    expect(next(blocks, 'b', { a: 3, b: 4 })).toBe('c');
  });

  it('vuelve a uno que se salteó entero', () => {
    expect(next(blocks, 'c', { a: 4, c: 4 })).toBe('b');
  });

  it('completa los intercalados antes de seguir', () => {
    expect(next([['a', 'b'], ['c']], 'b', { a: 3, b: 4 })).toBe('a');
  });
});

describe('ejercicios intercalados', () => {
  it('quedan juntos en el lugar del primero', () => {
    expect(groupBlocks(['a', 'b', 'c', 'd'], [['b', 'd']])).toEqual([['a'], ['b', 'd'], ['c']]);
    expect(groupBlocks(['a', 'b'], [['b', 'borrado']])).toEqual([['a'], ['b']]);
  });

  it('pasa al otro sin descanso, y descansa al completar la vuelta', () => {
    const done: Record<string, number> = { a: 1, b: 0 };
    const next = (id: string) => nextInSuperset(['a', 'b'], id, (x) => done[x], () => 3);
    expect(next('a')).toBe('b');
    done.b = 1;
    expect(next('b')).toBeNull();
    expect(nextInSuperset(['a', 'b'], 'a', (x) => ({ a: 4, b: 3 })[x]!, () => 3)).toBeNull(); // el otro ya terminó
  });
});
