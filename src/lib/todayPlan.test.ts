import { describe, expect, it } from 'vitest';
import { CATALOG } from '../data/defaults';
import type { Exercise, Workout } from '../data/types';
import { isSimilar, movementOf } from './similar';
import { notForSwap, planToday, skipExercise, swapExercise } from './todayPlan';

const exercise = (id: string, name = id): Exercise => ({ id, name, group: 'piernas', createdAt: '', updatedAt: '', deleted: 0 });
const byId = new Map([...['a', 'b', 'c', 'x', 'y'].map((id) => exercise(id)), exercise('p', 'Plancha')].map((e) => [e.id, e]));
const items = ['a', 'b', 'c'].map((exerciseId) => ({ exerciseId, sets: 4, reps: '12-10-8-6' }));
type Changes = Pick<Workout, 'swaps' | 'skipped' | 'supersets'>;
const plan = (changes: Changes, done: string[] = [], added: string[] = []) => planToday({ items, changes, done, added, byId });
const goal = (p: ReturnType<typeof plan>, id: string) => [p.targets.get(id)?.sets, p.targets.get(id)?.reps];

describe('los ejercicios del día', () => {
  it('sin cambios, los de la rutina, los hechos y los agregados', () => {
    expect(plan({}, ['x', 'b'], ['y']).order).toEqual(['a', 'b', 'c', 'x', 'y']);
  });

  it('el que reemplaza va en el mismo lugar, con el mismo objetivo', () => {
    const p = plan(swapExercise({}, 'b', 'x'));
    expect(p.order).toEqual(['a', 'x', 'c']);
    expect(goal(p, 'x')).toEqual([4, '12-10-8-6']);
    expect(p.insteadOf.get('x')).toBe('b');
  });

  it('si ya había series, quedan los dos y el nuevo lleva todas', () => {
    const p = plan(swapExercise({}, 'b', 'x'), ['b', 'b']);
    expect(p.order).toEqual(['a', 'b', 'x', 'c']);
    expect(goal(p, 'b')).toEqual([2, '12-10']);
    expect(goal(p, 'x')).toEqual([4, '12-10-8-6']);
  });

  it('se puede cambiar otra vez, y volver', () => {
    const once = swapExercise({}, 'b', 'x');
    const twice = swapExercise(once, 'x', 'y');
    expect(plan(twice).order).toEqual(['a', 'y', 'c']);
    expect(plan(swapExercise(twice, 'y', 'x')).order).toEqual(['a', 'x', 'c']);
    expect(plan(swapExercise(twice, 'y', 'b')).order).toEqual(['a', 'b', 'c']);
    // Volver no pierde lo que se hizo con el otro.
    expect(plan(swapExercise(once, 'x', 'b'), ['x']).order).toEqual(['a', 'b', 'c', 'x']);
  });

  it('un objetivo en tiempo no pasa a uno de repeticiones', () => {
    const o = { items: [{ exerciseId: 'p', sets: 3, reps: '30 seg' }], changes: swapExercise({}, 'p', 'x'), done: [], added: [], byId };
    expect(planToday(o).targets.get('x')).toMatchObject({ sets: 3, reps: '' });
  });

  it('se quita y se vuelve a poner, también uno que reemplazaba', () => {
    expect(plan(skipExercise({}, 'b')).order).toEqual(['a', 'c']);
    expect(plan(skipExercise({}, 'b')).targets.has('b')).toBe(false);
    const swapped = swapExercise({}, 'b', 'x');
    expect(plan({ ...swapped, ...skipExercise(swapped, 'x') }).order).toEqual(['a', 'c']);
    expect(plan(swapExercise(skipExercise({}, 'b'), 'a', 'b')).order).toEqual(['b', 'c']);
  });

  it('sigue intercalado con el nuevo', () => {
    expect(swapExercise({ supersets: [['a', 'b']] }, 'b', 'x').supersets).toEqual([['a', 'x']]);
    expect(skipExercise({ supersets: [['a', 'b']] }, 'b').supersets).toEqual([]);
  });

  it('no ofrece los que ya están ni los que otro reemplazó', () => {
    const changes = swapExercise({}, 'b', 'x');
    expect(notForSwap(changes, ['a', 'x', 'c'], 'a')).toEqual(['a', 'x', 'c', 'b']);
    expect(notForSwap(changes, ['a', 'x', 'c'], 'x')).toEqual(['a', 'x', 'c']);
  });
});

describe('parecidos', () => {
  const similar = (name: string) => {
    const e = CATALOG.find((c) => c.name === name)!;
    return CATALOG.filter((c) => isSimilar(e, c)).map((c) => c.name);
  };

  it('del mismo músculo y movimiento', () => {
    expect(similar('Prensa')).toEqual(expect.arrayContaining(['Sentadilla hack', 'Sentadilla con barra', 'Estocadas con mancuernas']));
    expect(similar('Prensa')).not.toContain('Gemelos en prensa');
    expect(similar('Camilla de isquiotibiales')).toEqual(expect.arrayContaining(['Curl femoral sentado', 'Peso muerto rumano']));
    expect(similar('Peck deck')).toEqual(expect.arrayContaining(['Cruce de poleas', 'Aperturas con mancuernas']));
    expect(similar('Peck deck')).not.toContain('Press banca con barra');
    expect(similar('Jalón al pecho')).not.toContain('Remo con barra');
    expect(similar('Vuelos laterales')).toEqual(expect.arrayContaining(['Vuelos laterales en polea', 'Vuelos laterales en máquina']));
  });

  it('reconoce el movimiento de todos los que trae la app', () => {
    expect(CATALOG.filter((e) => !movementOf(e)).map((e) => e.name)).toEqual([]);
  });
});
