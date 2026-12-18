// Simula un celular que ya tenía datos con la versión 1 y abre la versión nueva.
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';

describe('migración de la base del celular', () => {
  it('pasa los entrenamientos de tipo de día a músculos sin perder nada', async () => {
    const old = new Dexie('gym-tracker');
    old.version(1).stores({
      exercises: 'id, name, group, updatedAt',
      workouts: 'id, date, updatedAt',
      sets: 'id, workoutId, exerciseId, date, updatedAt',
      weekGoals: 'id, weekStart, updatedAt',
      meta: 'key',
    });
    const t = '2026-12-10T12:00:00.000Z';
    const b = { createdAt: t, updatedAt: t, deleted: 0 };
    await old.table('workouts').bulkAdd([
      { ...b, id: 'w1', date: '2026-12-10', dayType: 'pecho-triceps', note: 'cansado' },
      { ...b, id: 'w2', date: '2026-12-12', dayType: 'piernas-hombros', note: '' },
      { ...b, id: 'w3', date: '2026-12-15', dayType: 'otro', note: '' },
    ]);
    await old.table('sets').add({ ...b, id: 's1', workoutId: 'w1', exerciseId: 'e1', date: '2026-12-10', order: 1, weight: 40, reps: 10 });
    old.close();

    const { db, listCombos } = await import('./db');
    const workouts = await db.workouts.orderBy('date').toArray();
    expect(workouts.map((w) => [w.id, w.groups, w.note])).toEqual([
      ['w1', ['pecho', 'triceps'], 'cansado'],
      ['w2', ['hombros', 'piernas'], ''],
      ['w3', [], ''],
    ]);
    expect(workouts.every((w) => !('dayType' in w))).toBe(true);
    expect((await db.sets.get('s1'))?.weight).toBe(40);
    expect(await listCombos()).toEqual([]);
  });
});
