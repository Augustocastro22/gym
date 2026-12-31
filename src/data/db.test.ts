import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  addSet,
  applyPlate,
  convertTimed,
  changeRoutine,
  setMeasure,
  setStack,
  setPlate,
  setWeightUnit,
  convertSets,
  getExercise,
  renameExercise,
  setEquipment,
  setsForExercise,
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
  getWeekGoal,
  lastSessionSets,
  setsForWorkout,
  setWeekGoal,
  startWorkout,
  getWorkout,
  updateWorkout,
  trainedDates,
} from './db';
import { equipmentOf, unitFor, unitOf } from './equipment';

beforeEach(async () => {
  await Promise.all([db.exercises.clear(), db.workouts.clear(), db.sets.clear(), db.weekGoals.clear(), db.combos.clear(), db.routines.clear(), db.meta.clear()]);
});

describe('cambiar la rutina de un entrenamiento empezado', () => {
  it('no toca las series, limpia los cambios de la otra y ajusta los músculos', async () => {
    const press = await createExercise('Press de prueba', 'pecho');
    const squat = await createExercise('Sentadilla de prueba', 'piernas');
    const row = await createExercise('Remo de prueba', 'espalda');
    const a = await createRoutine({ name: 'A', groups: ['pecho', 'espalda'], items: [{ exerciseId: press.id, sets: 3, reps: '10' }, { exerciseId: row.id, sets: 3, reps: '10' }] });
    const b = await createRoutine({ name: 'B', groups: ['piernas'], items: [{ exerciseId: squat.id, sets: 4, reps: '8' }] });
    const w = await startWorkout('2026-11-03', a.groups, a.id);
    await updateWorkout(w.id, { swaps: { x: 'y' }, skipped: [row.id], removedRows: { [press.id]: [2] }, supersets: [[press.id, row.id]] });

    // Sin series: queda como si se hubiera empezado con la otra.
    await changeRoutine(w.id, b.id);
    const clean = (await getWorkout(w.id))!;
    expect(clean).toMatchObject({ routineId: b.id, groups: ['piernas'] });
    for (const key of ['swaps', 'skipped', 'removedRows', 'supersets'] as const) expect(clean[key]).toBeUndefined();

    // Con series: siguen, y su músculo también.
    await addSet(w, squat.id, 60, 8);
    await changeRoutine(w.id, a.id);
    expect((await setsForWorkout(w.id)).map((s) => [s.exerciseId, s.weight, s.reps])).toEqual([[squat.id, 60, 8]]);
    expect([...(await getWorkout(w.id))!.groups].sort()).toEqual(['espalda', 'pecho', 'piernas']);

    // Sin rutina: quedan los músculos de lo hecho.
    await changeRoutine(w.id);
    expect(await getWorkout(w.id)).toMatchObject({ groups: ['piernas'] });
    expect((await getWorkout(w.id))!.routineId).toBeUndefined();
  });
});

describe('ejercicios de ladrillos por peso', () => {
  it('anota kilos o libras, sin tocar lo cargado hasta que se corrige', async () => {
    const e = await createExercise('Camilla de isquios nueva', 'piernas');
    const w = await startWorkout('2026-12-30', ['piernas']);
    const unit = async () => unitFor((await getExercise(e.id))!);
    const units = async () => (await setsForWorkout(w.id)).map((s) => [s.weight, unitOf(s)]);
    expect(await unit()).toBe('ladrillos');
    await addSet(w, e.id, 6, 12);
    await setStack(e.id, 'peso');
    expect(await unit()).toBe('kg');
    await addSet(w, e.id, 35, 12);
    expect(await units()).toEqual([[6, 'ladrillos'], [35, 'kg']]);
    await setWeightUnit(e.id, 'lb');
    expect(await unit()).toBe('lb');
    await convertSets(e.id, 'kg');
    expect(await units()).toEqual([[6, 'kg'], [35, 'kg']]);
    await setStack(e.id, 'ladrillos');
    expect(await unit()).toBe('ladrillos');
  });
});

describe('ejercicios por tiempo', () => {
  it('guarda los segundos, y corrige los que se anotaron como repeticiones', async () => {
    const e = await createExercise('Plancha rara', 'abdominales', 'sinpeso', 'tiempo');
    const w = await startWorkout('2026-12-30', ['abdominales']);
    await addSet(w, e.id, 0, 12);
    await addSet(w, e.id, 0, 30, undefined, true);
    const timed = async () => (await setsForWorkout(w.id)).map((s) => [s.reps, s.timed]);
    expect(await timed()).toEqual([[12, undefined], [30, 1]]);
    await convertTimed(e.id, true);
    expect(await timed()).toEqual([[12, 1], [30, 1]]);
    await convertTimed(e.id, false);
    expect(await timed()).toEqual([[12, undefined], [30, undefined]]);
    await setMeasure(e.id, 'reps');
    expect((await getExercise(e.id))?.measure).toBe('reps');
  });

  it('sigue siendo por tiempo al cambiarle el nombre', async () => {
    const e = await createExercise('Plancha', 'abdominales');
    await renameExercise(e.id, 'Tabla');
    expect((await getExercise(e.id))?.measure).toBe('tiempo');
  });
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

describe('libras y peso del ladrillo', () => {
  it('las series nuevas usan la unidad del ejercicio, y lo cargado no cambia', async () => {
    const w = await startWorkout('2026-12-30', ['pecho']);
    const press = await createExercise('Press banca', 'pecho');
    const inKg = await addSet(w, press.id, 40, 10);
    await setWeightUnit(press.id, 'lb');
    const inLb = await addSet(w, press.id, 90, 10);
    expect([inKg.unit, inLb.unit]).toEqual(['kg', 'lb']);
    // Se cargó como kg pero la máquina estaba en libras: se corrige solo esa serie.
    await updateSet(inKg.id, 40, 10, 'lb');
    expect((await db.sets.get(inKg.id))!.unit).toBe('lb');
    await updateSet(inKg.id, 45, 10);
    expect((await db.sets.get(inKg.id))!.unit).toBe('lb');
  });

  it('cada serie recuerda cuánto pesaba el ladrillo ese día', async () => {
    const w = await startWorkout('2026-12-30', ['pecho']);
    const peck = await createExercise('Peck deck', 'pecho');
    const before = await addSet(w, peck.id, 8, 10);
    expect(before.plateWeight).toBeUndefined();
    await setPlate(peck.id, 5, 'kg');
    const five = await addSet(w, peck.id, 8, 10);
    await setPlate(peck.id, 10, 'lb');
    expect(await db.sets.get(five.id)).toMatchObject({ plateWeight: 5, plateUnit: 'kg' });
    await applyPlate(peck.id); // solo las que no tenían
    expect(await db.sets.get(before.id)).toMatchObject({ plateWeight: 10, plateUnit: 'lb' });
    expect(await db.sets.get(five.id)).toMatchObject({ plateWeight: 5, plateUnit: 'kg' });
    await applyPlate(peck.id, true);
    expect(await db.sets.get(five.id)).toMatchObject({ plateWeight: 10, plateUnit: 'lb' });
    await setPlate(peck.id, null, 'kg');
    expect((await addSet(w, peck.id, 8, 10)).plateWeight).toBeUndefined();
  });

  it('corregir ladrillos no toca las series en libras cuando el ejercicio va en kilos', async () => {
    const w = await startWorkout('2026-12-30', ['pecho']);
    const press = await createExercise('Press banca', 'pecho');
    await setWeightUnit(press.id, 'lb');
    const lb = await addSet(w, press.id, 90, 10);
    await convertSets(press.id, 'kg');
    expect((await db.sets.get(lb.id))!.unit).toBe('lb');
  });
});

describe('cargar un día que ya pasó', () => {
  it('cuenta en su fecha y no aparece como la última vez de un día anterior', async () => {
    const press = await createExercise('Press banca', 'pecho');
    const today = await startWorkout('2026-12-30', ['pecho']);
    await addSet(today, press.id, 45, 10);
    const yesterday = await startWorkout('2026-12-29', ['pecho']);
    await addSet(yesterday, press.id, 40, 10);
    expect(await trainedDates('2026-12-28', '2027-01-03')).toEqual(new Set(['2026-12-29', '2026-12-30']));
    expect((await lastSessionSets(press.id, '2026-12-30'))[0].weight).toBe(40);
    expect(await lastSessionSets(press.id, '2026-12-29')).toEqual([]);
  });
});

describe('entrenamientos y series', () => {
  it('un entrenamiento por día', async () => {
    const a = await startWorkout('2026-12-17', ['pecho', 'triceps']);
    const b = await startWorkout('2026-12-17', ['hombros', 'piernas']);
    expect(b.id).toBe(a.id);
  });

  it('numera las series y al borrar una las demás siguen en su renglón', async () => {
    const w = await startWorkout('2026-12-17', ['pecho', 'triceps']);
    const press = await createExercise('Press de banca', 'pecho');
    const s1 = await addSet(w, press.id, 40, 10);
    await addSet(w, press.id, 40, 10);
    await addSet(w, press.id, 40, 8);
    expect((await setsForWorkout(w.id)).map((s) => s.order)).toEqual([1, 2, 3]);

    await deleteSet(s1.id);
    const left = await setsForWorkout(w.id);
    expect(left.map((s) => [s.order, s.reps])).toEqual([[2, 10], [3, 8]]);
    // Al volver a cargarla va a su renglón, y dos toques seguidos no la duplican.
    const again = await addSet(w, press.id, 45, 9, 1);
    expect((await addSet(w, press.id, 45, 9, 1)).id).toBe(again.id);
    expect((await setsForWorkout(w.id)).map((s) => s.order).sort()).toEqual([1, 2, 3]);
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

describe('mancuernas, barra, ladrillos y discos', () => {
  it('los ejercicios que trae la app ya vienen clasificados', async () => {
    await ensureDefaults();
    const by = new Map((await listExercises()).map((e) => [e.name, equipmentOf(e)]));
    const sorted = (list: string[]) => list.sort((a, b) => a.localeCompare(b, 'es'));
    const names = (type: string) => sorted([...by].filter(([, t]) => t === type).map(([n]) => n));
    expect(names('discos')).toEqual(sorted([
      'Prensa', 'Sentadilla hack', 'Press inclinado Hammer', 'Remo Hammer', 'Remo con barra T', 'Vuelos frontales con disco',
      'Gemelos sentado', 'Gemelos en prensa', 'Giros rusos con disco',
      // Sin peso, o con un disco encima
      'Espinales', 'Espinales en banco', 'Abdominales cortos', 'Abdominales bisagra', 'Abdominales acordeón', 'Abdominales a una pierna',
      'Elevación de piernas colgado', 'Toque de talones', 'Plancha', 'Plancha lateral', 'Bird dog',
    ]));
    expect(names('barra')).toEqual(sorted([
      'Curl con barra', 'Curl con barra Z', 'Curl en banco Scott', 'Curl invertido con barra', 'Hip thrust', 'Peso muerto',
      'Peso muerto rumano', 'Peso muerto sumo', 'Press banca agarre cerrado', 'Press banca con barra', 'Press banca declinado con barra',
      'Press banca inclinado con barra', 'Press banca en Smith', 'Press francés', 'Press militar con barra', 'Remo al mentón',
      'Remo con barra', 'Encogimientos con barra', 'Dominadas australianas', 'Sentadilla con barra', 'Sentadilla al cajón',
      'Sentadilla en Smith', 'Sentadilla frontal',
    ]));
    expect(names('mancuernas')).toEqual(sorted([
      'Aperturas con mancuernas', 'Aperturas inclinadas con mancuernas', 'Aperturas declinadas con mancuernas', 'Pullover con mancuerna',
      'Curl alternado con mancuernas', 'Curl alternado en banco inclinado', 'Curl concentrado', 'Curl martillo', 'Encogimientos con mancuernas',
      'Estocadas con mancuernas', 'Extensión de tríceps con mancuerna', 'Pájaros', 'Patada de tríceps', 'Press Arnold',
      'Press de hombros con mancuernas', 'Press inclinado con mancuernas', 'Press plano con mancuernas', 'Press declinado con mancuernas',
      'Press francés con mancuernas', 'Remo con mancuerna', 'Remo con mancuernas en banco inclinado', 'Peso muerto rumano con mancuernas',
      'Sentadilla búlgara', 'Sentadilla goblet', 'Sentadilla sumo con mancuerna', 'Subidas al cajón con mancuernas',
      'Vuelos frontales', 'Vuelos laterales', 'Vuelos laterales con rotación',
    ]));
    for (const n of ['Peck deck', 'Jalón al pecho', 'Tríceps en polea con barra', 'Sillón de cuádriceps']) expect(by.get(n)).toBe('ladrillos');
  });

  it('una serie se guarda en la unidad del ejercicio', async () => {
    const w = await startWorkout('2026-12-30', ['pecho']);
    const peck = await createExercise('Peck deck', 'pecho');
    const press = await createExercise('Press banca con barra', 'pecho');
    expect((await addSet(w, peck.id, 8, 12)).unit).toBe('ladrillos');
    expect((await addSet(w, press.id, 40, 10)).unit).toBe('kg');
  });

  it('cambiar con qué se hace no toca lo cargado, hasta que se pide corregirlo', async () => {
    const w = await startWorkout('2026-12-30', ['pecho']);
    const e = await createExercise('Mi ejercicio raro', 'pecho');
    await addSet(w, e.id, 8, 12);
    await setEquipment(e.id, 'ladrillos');
    expect((await setsForExercise(e.id)).map(unitOf)).toEqual(['kg']);
    await convertSets(e.id, 'ladrillos');
    expect((await setsForExercise(e.id)).map((s) => [s.weight, unitOf(s)])).toEqual([[8, 'ladrillos']]);
  });

  it('renombrar no cambia con qué se hace', async () => {
    const e = await createExercise('Press de pecho en máquina', 'pecho');
    await renameExercise(e.id, 'Hammer');
    expect(equipmentOf((await getExercise(e.id))!)).toBe('ladrillos');
  });
});
