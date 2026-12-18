import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  addSet,
  createExercise,
  db,
  deleteSet,
  exportBackup,
  getWeekGoal,
  importBackup,
  lastSessionSets,
  setsForWorkout,
  setWeekGoal,
  startWorkout,
  trainedDates,
} from './db';

beforeEach(async () => {
  await Promise.all([db.exercises.clear(), db.workouts.clear(), db.sets.clear(), db.weekGoals.clear(), db.meta.clear()]);
});

describe('ejercicios', () => {
  it('no duplica un ejercicio escrito distinto', async () => {
    const a = await createExercise('Press de banca', 'pecho');
    const b = await createExercise('  press de  BANCA ', 'pecho');
    const c = await createExercise('Extensión de tríceps', 'triceps');
    const d = await createExercise('extension de triceps', 'triceps');
    expect(b.id).toBe(a.id);
    expect(d.id).toBe(c.id);
    expect(await db.exercises.count()).toBe(2);
  });
});

describe('entrenamientos y series', () => {
  it('un entrenamiento por día', async () => {
    const a = await startWorkout('2026-12-17', 'pecho-triceps');
    const b = await startWorkout('2026-12-17', 'piernas-hombros');
    expect(b.id).toBe(a.id);
  });

  it('numera las series y renumera al borrar', async () => {
    const w = await startWorkout('2026-12-17', 'pecho-triceps');
    const press = await createExercise('Press de banca', 'pecho');
    const s1 = await addSet(w, press.id, 40, 10);
    await addSet(w, press.id, 40, 10);
    await addSet(w, press.id, 40, 8);
    expect((await setsForWorkout(w.id)).map((s) => s.order)).toEqual([1, 2, 3]);

    await deleteSet(s1.id);
    const left = await setsForWorkout(w.id);
    expect(left.map((s) => [s.order, s.reps])).toEqual([[1, 10], [2, 8]]);
    // lo borrado queda marcado, no se elimina
    expect((await db.sets.get(s1.id))?.deleted).toBe(1);
  });

  it('trae las series de la última vez', async () => {
    const press = await createExercise('Press de banca', 'pecho');
    const w1 = await startWorkout('2026-12-08', 'pecho-triceps');
    await addSet(w1, press.id, 37.5, 10);
    const w2 = await startWorkout('2026-12-10', 'pecho-triceps');
    await addSet(w2, press.id, 40, 10);
    await addSet(w2, press.id, 40, 9);
    const w3 = await startWorkout('2026-12-17', 'pecho-triceps');
    await addSet(w3, press.id, 42.5, 8);

    const last = await lastSessionSets(press.id, '2026-12-17');
    expect(last.map((s) => [s.date, s.weight, s.reps])).toEqual([
      ['2026-12-10', 40, 10],
      ['2026-12-10', 40, 9],
    ]);
  });

  it('cuenta los días entrenados en la semana', async () => {
    const press = await createExercise('Press de banca', 'pecho');
    for (const date of ['2026-12-13', '2026-12-14', '2026-12-16', '2026-12-21']) {
      const w = await startWorkout(date, 'pecho-triceps');
      await addSet(w, press.id, 40, 10);
      await addSet(w, press.id, 40, 10);
    }
    // un entrenamiento empezado sin series no cuenta
    await startWorkout('2026-12-17', 'otro');
    const dates = await trainedDates('2026-12-14', '2026-12-20');
    expect([...dates].sort()).toEqual(['2026-12-14', '2026-12-16']);
  });
});

describe('meta semanal', () => {
  it('guarda y cambia la meta', async () => {
    expect(await getWeekGoal('2026-12-14')).toBeUndefined();
    await setWeekGoal('2026-12-14', 4);
    await setWeekGoal('2026-12-14', 3);
    expect((await getWeekGoal('2026-12-14'))?.days).toBe(3);
    expect(await db.weekGoals.count()).toBe(1);
  });
});

describe('copia de seguridad', () => {
  it('restaura todo en un celular vacío', async () => {
    const press = await createExercise('Press de banca', 'pecho');
    const w = await startWorkout('2026-12-17', 'pecho-triceps');
    await addSet(w, press.id, 40, 10);
    await setWeekGoal('2026-12-14', 4);
    const backup = JSON.parse(JSON.stringify(await exportBackup()));

    await Promise.all([db.exercises.clear(), db.workouts.clear(), db.sets.clear(), db.weekGoals.clear()]);
    const result = await importBackup(backup);
    expect(result).toEqual({ added: 4, updated: 0, unchanged: 0 });
    expect((await setsForWorkout(w.id))[0].weight).toBe(40);
  });

  it('no pisa datos nuevos con una copia vieja', async () => {
    const press = await createExercise('Press de banca', 'pecho');
    const old = JSON.parse(JSON.stringify(await exportBackup()));
    await new Promise((r) => setTimeout(r, 5));
    await db.exercises.update(press.id, { name: 'Press plano', updatedAt: new Date().toISOString() });

    const result = await importBackup(old);
    expect(result).toEqual({ added: 0, updated: 0, unchanged: 1 });
    expect((await db.exercises.get(press.id))?.name).toBe('Press plano');
  });

  it('rechaza archivos que no son una copia', async () => {
    await expect(importBackup({ hola: 1 })).rejects.toThrow('no es una copia');
  });
});
