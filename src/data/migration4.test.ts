// Simula un celular que ya tenía datos con la versión 3 (la que está publicada) y abre la versión 4.
// Va en su propio archivo: cada uno abre la base una sola vez.
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { expect, it } from 'vitest';

it('de la versión 3 a la 4 no se pierde nada y se pueden guardar fotos', async () => {
  const old = new Dexie('gym-tracker');
  old.version(3).stores({
    exercises: 'id, name, group, updatedAt',
    workouts: 'id, date, updatedAt',
    sets: 'id, workoutId, exerciseId, date, updatedAt',
    weekGoals: 'id, weekStart, updatedAt',
    combos: 'id, updatedAt',
    routines: 'id, updatedAt',
    meta: 'key',
  });
  const b = { createdAt: '2026-12-30T12:00:00.000Z', updatedAt: '2026-12-30T12:00:00.000Z', deleted: 0 };
  await old.table('exercises').add({ ...b, id: 'e1', name: 'Depresiones', group: 'espalda' });
  await old.table('workouts').add({ ...b, id: 'w1', date: '2026-12-30', groups: ['espalda'], note: '' });
  await old.table('sets').add({ ...b, id: 's1', workoutId: 'w1', exerciseId: 'e1', date: '2026-12-30', order: 1, weight: 5, unit: 'kg', reps: 15 });
  await old.table('routines').add({ ...b, id: 'r1', name: 'Día 3', groups: ['espalda'], items: [{ exerciseId: 'e1', sets: 4, reps: '12' }], order: 0 });
  await old.table('meta').add({ key: 'seed:exercises', value: '1' });
  old.close();

  const { db, ensureDefaults, getExercise, setPhoto, setsForExercise } = await import('./db');
  expect(db.verno).toBe(4);
  await ensureDefaults();
  expect((await getExercise('e1'))?.name).toBe('Depresiones');
  expect(await setsForExercise('e1')).toMatchObject([{ id: 's1', weight: 5, reps: 15 }]);
  expect((await db.routines.get('r1'))?.items).toHaveLength(1);
  await setPhoto('e1', { bytes: new ArrayBuffer(2), type: 'image/jpeg' });
  expect(await db.photos.count()).toBe(1);
});
