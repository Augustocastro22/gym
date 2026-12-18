import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  addSet,
  createExercise,
  createRoutine,
  deleteRoutine,
  listRoutines,
  updateRoutine,
  updateSet,
  db,
  deleteCombo,
  deleteSet,
  ensureDefaults,
  listCombos,
  listExercises,
  saveCombo,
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
  await Promise.all([db.exercises.clear(), db.workouts.clear(), db.sets.clear(), db.weekGoals.clear(), db.combos.clear(), db.routines.clear(), db.meta.clear()]);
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
    const a = await startWorkout('2026-12-17', ['pecho', 'triceps']);
    const b = await startWorkout('2026-12-17', ['hombros', 'piernas']);
    expect(b.id).toBe(a.id);
  });

  it('numera las series y renumera al borrar', async () => {
    const w = await startWorkout('2026-12-17', ['pecho', 'triceps']);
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
    const w1 = await startWorkout('2026-12-08', ['pecho', 'triceps']);
    await addSet(w1, press.id, 37.5, 10);
    const w2 = await startWorkout('2026-12-10', ['pecho', 'triceps']);
    await addSet(w2, press.id, 40, 10);
    await addSet(w2, press.id, 40, 9);
    const w3 = await startWorkout('2026-12-17', ['pecho', 'triceps']);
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
      const w = await startWorkout(date, ['pecho', 'triceps']);
      await addSet(w, press.id, 40, 10);
      await addSet(w, press.id, 40, 10);
    }
    // un entrenamiento empezado sin series no cuenta
    await startWorkout('2026-12-17', []);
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
    const w = await startWorkout('2026-12-17', ['pecho', 'triceps']);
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

describe('combinaciones', () => {
  it('guarda sin duplicar y en orden canónico', async () => {
    const a = await saveCombo(['triceps', 'pecho']);
    const b = await saveCombo(['pecho', 'triceps']);
    await saveCombo(['hombros', 'pecho', 'triceps']);
    expect(b?.id).toBe(a?.id);
    const list = await listCombos();
    expect(list.map((c) => c.groups)).toEqual([
      ['pecho', 'triceps'],
      ['pecho', 'hombros', 'triceps'],
    ]);
  });

  it('las borradas no aparecen', async () => {
    const a = await saveCombo(['piernas']);
    await deleteCombo(a!.id);
    expect(await listCombos()).toEqual([]);
    expect((await db.combos.get(a!.id))?.deleted).toBe(1);
  });
});

describe('datos que trae la app', () => {
  it('carga ejercicios y combinaciones una sola vez', async () => {
    await ensureDefaults();
    const exercises = await listExercises();
    const combos = await listCombos();
    expect(exercises.length).toBeGreaterThan(50);
    expect(exercises.find((e) => e.name === 'Curl alternado con mancuernas')?.group).toBe('biceps');
    expect(combos.map((c) => c.groups)).toEqual([
      ['pecho', 'triceps'],
      ['espalda', 'biceps'],
      ['hombros', 'piernas'],
    ]);

    await ensureDefaults();
    expect((await listExercises()).length).toBe(exercises.length);
    expect((await listCombos()).length).toBe(3);
  });

  it('no duplica un ejercicio que ya existía con el mismo nombre', async () => {
    const mine = await createExercise('press banca con BARRA', 'pecho');
    await ensureDefaults();
    const matches = (await listExercises()).filter((e) => e.name.toLowerCase() === 'press banca con barra');
    expect(matches.map((e) => e.id)).toEqual([mine.id]);
  });

  it('no vuelve a cargar una combinación borrada', async () => {
    await ensureDefaults();
    const [first] = await listCombos();
    await deleteCombo(first.id);
    await ensureDefaults();
    expect((await listCombos()).length).toBe(2);
  });
});

describe('copias de la versión anterior', () => {
  it('convierte el tipo de día en músculos', async () => {
    const t = '2026-12-10T12:00:00.000Z';
    const result = await importBackup({
      app: 'gym-tracker',
      version: 1,
      exportedAt: t,
      exercises: [],
      workouts: [{ id: 'w1', createdAt: t, updatedAt: t, deleted: 0, date: '2026-12-10', dayType: 'biceps-espalda', note: '' }],
      sets: [],
      weekGoals: [],
    });
    expect(result.added).toBe(1);
    const w = await db.workouts.get('w1');
    expect(w?.groups).toEqual(['espalda', 'biceps']);
    expect(w).not.toHaveProperty('dayType');
  });
});

describe('rutinas', () => {
  it('crea, edita y borra', async () => {
    const press = await createExercise('Press banca con barra', 'pecho');
    const tri = await createExercise('Tríceps en polea con soga', 'triceps');
    const r = await createRoutine({
      name: '  Día   1 ',
      groups: ['triceps', 'pecho'],
      items: [
        { exerciseId: press.id, sets: 4, reps: ' 12-10-8-6 ' },
        { exerciseId: tri.id, sets: 0, reps: '12' },
      ],
    });
    expect(r).toMatchObject({ name: 'Día 1', groups: ['pecho', 'triceps'] });
    expect(r.items).toEqual([
      { exerciseId: press.id, sets: 4, reps: '12-10-8-6' },
      { exerciseId: tri.id, sets: null, reps: '12' },
    ]);

    await updateRoutine(r.id, { name: '', groups: [], items: [{ exerciseId: tri.id, sets: 3, reps: '15' }] });
    const [edited] = await listRoutines();
    expect(edited).toMatchObject({ name: 'Rutina', items: [{ exerciseId: tri.id, sets: 3, reps: '15' }] });

    await deleteRoutine(r.id);
    expect(await listRoutines()).toEqual([]);
  });

  it('al empezar con rutina guarda de qué rutina viene', async () => {
    const press = await createExercise('Press banca con barra', 'pecho');
    const r = await createRoutine({ name: 'Día 1', groups: ['pecho'], items: [{ exerciseId: press.id, sets: 4, reps: '10' }] });
    const w = await startWorkout('2026-12-18', ['pecho'], r.id);
    expect(w.routineId).toBe(r.id);
  });

  it('elegir una rutina con el entrenamiento de hoy ya empezado se la suma', async () => {
    const w = await startWorkout('2026-12-18', ['piernas']);
    const r = await createRoutine({ name: 'Brazos', groups: ['biceps'], items: [] });
    const again = await startWorkout('2026-12-18', ['biceps'], r.id);
    expect(again.id).toBe(w.id);
    expect(again).toMatchObject({ routineId: r.id, groups: ['biceps', 'piernas'] });
  });
});

describe('editar series', () => {
  it('cambia peso y repeticiones sin cambiar el número de serie', async () => {
    const w = await startWorkout('2026-12-18', ['pecho']);
    const press = await createExercise('Press banca con barra', 'pecho');
    await addSet(w, press.id, 40, 10);
    const s2 = await addSet(w, press.id, 40, 10);
    await updateSet(s2.id, 42.5, 8);
    const sets = await setsForWorkout(w.id);
    expect(sets.map((s) => [s.order, s.weight, s.reps])).toEqual([
      [1, 40, 10],
      [2, 42.5, 8],
    ]);
    expect(sets[1].updatedAt >= sets[1].createdAt).toBe(true);
  });
});

describe('copias con rutinas', () => {
  it('guarda y restaura rutinas', async () => {
    const press = await createExercise('Press banca con barra', 'pecho');
    await createRoutine({ name: 'Día 1', groups: ['pecho'], items: [{ exerciseId: press.id, sets: 4, reps: '10' }] });
    const backup = JSON.parse(JSON.stringify(await exportBackup()));
    expect(backup.version).toBe(3);
    await db.routines.clear();
    await importBackup(backup);
    expect((await listRoutines()).map((r) => r.name)).toEqual(['Día 1']);
  });

  it('acepta copias de la versión 2', async () => {
    const t = '2026-12-17T12:00:00.000Z';
    const result = await importBackup({
      app: 'gym-tracker',
      version: 2,
      exportedAt: t,
      exercises: [],
      workouts: [{ id: 'w2', createdAt: t, updatedAt: t, deleted: 0, date: '2026-12-17', groups: ['pecho'], note: '' }],
      sets: [],
      weekGoals: [],
      combos: [],
    });
    expect(result.added).toBe(1);
    expect(await listRoutines()).toEqual([]);
  });
});
