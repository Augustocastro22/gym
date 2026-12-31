import { describe, expect, it } from 'vitest';
import type { WorkoutSet } from '../data/types';
import { loadDrafts, saveDrafts } from './drafts';
import { buildRows, groupBlocks, nextExercise, nextInSuperset, placeSets, plannedWithout, previousText, targetText } from './setRows';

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

  it('lo que se escribe o se hace en una serie no cambia a las demás', () => {
    expect(values(buildRows({ sets: [set(1, 25, 6)], last, count: 3, unit: 'kg', drafts: {} }))).toEqual(['25×6', '20×9', '17,5×8']);
    const rows = buildRows({ sets: [], last, count: 3, unit: 'kg', drafts: { 1: { weight: '30' } } });
    expect(values(rows)).toEqual(['20×10', '30×9', '17,5×8']);
    expect(rows.map((r) => r.typed?.weight)).toEqual([false, true, false]);
  });

  it('una serie hecha queda en su renglón, aunque la de arriba no se haya hecho', () => {
    const drafts = { 0: { weight: '30' }, 2: { weight: '45' } };
    const rows = buildRows({ sets: [set(2, 50, 12)], last, count: 3, unit: 'kg', drafts });
    expect(values(rows)).toEqual(['30×10', '50×12', '45×8']);
    expect(rows.map((r) => !!r.set)).toEqual([false, true, false]);
  });

  it('en un ejercicio nuevo, solo la serie que sigue toma lo de la anterior', () => {
    expect(values(buildRows({ sets: [], last: [], count: 3, unit: 'kg', drafts: { 0: { weight: '40', reps: '8' } } }))).toEqual(['40×8', '×10', '×10']);
    expect(values(buildRows({ sets: [set(1, 40, 8)], last: [], count: 3, unit: 'kg', drafts: {} }))).toEqual(['40×8', '40×8', '×10']);
  });

  it('un casillero que quedó vacío vuelve a lo sugerido', () => {
    const drafts = { 0: { weight: '', reps: '' } };
    expect(values(buildRows({ sets: [], last, count: 1, unit: 'kg', drafts }))).toEqual(['20×10']);
    expect(values(buildRows({ sets: [], last: [], count: 1, unit: 'kg', drafts }))).toEqual(['×10']);
  });

  it('no pierde series si dos dicen el mismo renglón', () => {
    const twice = [set(1, 20, 10), { ...set(1, 25, 9), id: 'otro' }, set(2, 30, 8)];
    expect(placeSets(twice).map((s) => s?.weight)).toEqual([20, 25, 30]);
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

describe('series que se sacan con la cruz', () => {
  const rows = (removed: number[], sets: WorkoutSet[] = []) =>
    buildRows({ sets, last: [], target: { exerciseId: 'e', sets: 4, reps: '12-10-8-6' }, count: 4, unit: 'kg', drafts: {}, removed });

  it('las demás conservan su lugar y su objetivo', () => {
    expect(rows([1]).filter((r) => !r.removed).map((r) => r.reps)).toEqual(['12', '8', '6']);
  });

  it('la que sigue toma el peso de la última hecha, aunque se haya sacado la del medio', () => {
    expect(values(rows([1], [set(1, 40, 12)]))).toEqual(['40×12', '×10', '40×8', '×6']);
  });

  it('una serie hecha se ve siempre', () => {
    expect(rows([1], [set(2, 40, 10)]).map((r) => !!r.removed)).toEqual([false, false, false, false]);
  });

  it('no cuentan entre las previstas', () => {
    expect(plannedWithout(4, undefined, [])).toBe(4);
    expect(plannedWithout(4, [3], [set(1, 40, 12)])).toBe(3);
    expect(plannedWithout(4, [3, 5], [])).toBe(3); // la 5 era una agregada
    expect(plannedWithout(2, [0, 1], [set(3, 40, 12)])).toBe(1);
  });
});

describe('series por tiempo', () => {
  const reps = (o: Partial<Parameters<typeof buildRows>[0]>) =>
    buildRows({ sets: [], last: [], count: 3, unit: 'kg', drafts: {}, timed: true, ...o }).map((r) => r.reps);
  const target = (text: string) => ({ exerciseId: 'e', sets: 3, reps: text });

  it('sugiere los segundos de la rutina, los de la última vez o 30', () => {
    expect(reps({})).toEqual(['30', '30', '30']);
    expect(reps({ target: target('1 min') })).toEqual(['60', '60', '60']);
    expect(reps({ target: target('30-45-60 seg') })).toEqual(['30', '45', '60']);
    expect(reps({ last: [set(1, 0, 50, { timed: 1 }), set(2, 0, 40, { timed: 1 })] })).toEqual(['50', '40', '30']);
  });

  it('no toma repeticiones como segundos, ni al revés', () => {
    expect(reps({ last: [set(1, 0, 12)] })[0]).toBe('30');
    expect(reps({ last: [set(1, 0, 50, { timed: 1 })], timed: false })[0]).toBe('10');
    expect(reps({ drafts: { 0: { reps: '12' }, 1: { seconds: '75' } } })).toEqual(['30', '75', '30']);
  });

  it('muestra el tiempo y el objetivo con su unidad', () => {
    expect(previousText(set(1, 0, 90, { timed: 1 }), 'kg')).toBe('1:30');
    expect(previousText(set(1, 10, 30, { timed: 1 }), 'kg')).toBe('10 × 0:30');
    expect(targetText(target('30 seg'))).toBe('3 × 30 seg');
    expect(targetText({ sets: null, reps: '1 min' })).toBe('1 min');
    expect(targetText({ sets: null, reps: '10' })).toBe('10 repeticiones');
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

describe('lo escrito sin tildar', () => {
  it('queda guardado por ejercicio, solo en ese entrenamiento', () => {
    const data = new Map<string, string>();
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    saveDrafts('w1', 'a', { 1: { weight: '50' } }, store);
    saveDrafts('w1', 'b', { 0: { reps: '8' } }, store);
    expect(loadDrafts('w1', 'a', store)).toEqual({ 1: { weight: '50' } });
    expect(loadDrafts('w1', 'b', store)).toEqual({ 0: { reps: '8' } });
    expect(loadDrafts('w2', 'a', store)).toEqual({});
    data.set('gym-drafts', '{roto');
    expect(loadDrafts('w1', 'a', store)).toEqual({});
  });
});
