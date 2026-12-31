// Compartir una rutina de un celular a otro: se vacía la base en el medio para hacer de "otro celular".
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createExercise,
  createRoutine,
  db,
  deleteRoutine,
  ensureDefaults,
  getExercise,
  getRoutine,
  listExercises,
  listRoutines,
  previewShared,
  renameExercise,
  routineToShare,
  saveShared,
  setEquipment,
  updateRoutine,
} from './db';
import { decodeDays, encodeDays, type SharedRoutine } from '../lib/shareLink';

const encodeOne = (r: SharedRoutine) => encodeDays([r]);
const decodeOne = async (code: string) => {
  const days = await decodeDays(code);
  expect(days).toHaveLength(1);
  return days[0];
};

async function newPhone() {
  await Promise.all(db.tables.map((t) => t.clear()));
  await ensureDefaults();
}

async function link(id: string): Promise<SharedRoutine> {
  return decodeOne(await encodeOne((await routineToShare(id))!));
}

const BENCH = 'seed-press-banca-con-barra';

beforeEach(newPhone);

describe('compartir una rutina', () => {
  it('un ejercicio por tiempo llega con la unidad, y no figura como cambiado', async () => {
    const own = await createExercise('Equilibrio', 'movilidad', 'sinpeso', 'tiempo');
    const items = [
      { exerciseId: 'seed-plancha', sets: 3, reps: '40' },
      { exerciseId: own.id, sets: 3, reps: '10' }, // eran repeticiones: se pasó a tiempo después
    ];
    const r = await createRoutine({ name: 'Core', groups: ['movilidad'], items });
    const shared = await link(r.id);
    expect(shared.items.map((i) => i.reps)).toEqual(['40 seg', '10']);
    expect((await previewShared(shared)).changed).toBe(false);
  });

  it('llega con nombre, músculos, orden y objetivos, y crea los ejercicios hechos a mano', async () => {
    const own = await createExercise('Press Svend', 'pecho', 'discos');
    const r = await createRoutine({
      name: 'Día 1',
      groups: ['triceps', 'pecho'],
      items: [
        { exerciseId: own.id, sets: 3, reps: '12-10-8' },
        { exerciseId: BENCH, sets: null, reps: '10' },
      ],
    });
    const shared = await link(r.id);

    await newPhone();
    const before = (await listExercises()).length;
    const preview = await previewShared(shared);
    expect(preview.exercises.map((e) => e?.id)).toEqual([undefined, BENCH]);
    expect(preview.saved).toBeUndefined();
    // Mirarla no guarda nada.
    expect(await listRoutines()).toHaveLength(0);
    expect(await listExercises()).toHaveLength(before);

    const saved = await saveShared(shared);
    expect(saved.id).not.toBe(r.id);
    expect(saved).toMatchObject({ name: 'Día 1', groups: ['pecho', 'triceps'] });
    expect(saved.items[1]).toEqual({ exerciseId: BENCH, sets: null, reps: '10' });
    expect(saved.items[0]).toMatchObject({ sets: 3, reps: '12-10-8' });
    expect(await getExercise(saved.items[0].exerciseId)).toMatchObject({
      name: 'Press Svend',
      group: 'pecho',
      equipment: 'discos',
    });
    expect(await listExercises()).toHaveLength(before + 1);
  });

  it('usa el ejercicio propio del mismo nombre, sin cambiarle nada', async () => {
    const theirs = await createExercise('Remo Pendlay', 'espalda', 'barra');
    const r = await createRoutine({ name: 'Espalda', groups: ['espalda'], items: [{ exerciseId: theirs.id, sets: 4, reps: '8' }] });
    const shared = await link(r.id);

    await newPhone();
    const mine = await createExercise('remo  PENDLAY', 'otro', 'discos');
    const saved = await saveShared(shared);
    expect(saved.items[0].exerciseId).toBe(mine.id);
    expect(await getExercise(mine.id)).toEqual(mine);
  });

  it('un ejercicio de la app al que se le cambió el nombre sigue siendo el mismo', async () => {
    await renameExercise(BENCH, 'Banco plano');
    await setEquipment(BENCH, 'discos');
    const r = await createRoutine({ name: 'A', groups: [], items: [{ exerciseId: BENCH, sets: 4, reps: '10' }] });
    const shared = await link(r.id);
    await newPhone();
    expect((await saveShared(shared)).items[0].exerciseId).toBe(BENCH);

    // Y al revés: se lo cambió quien la recibe.
    await newPhone();
    const r2 = await createRoutine({ name: 'B', groups: [], items: [{ exerciseId: BENCH, sets: 4, reps: '10' }] });
    const shared2 = await link(r2.id);
    await newPhone();
    await renameExercise(BENCH, 'Banco plano');
    expect((await saveShared(shared2)).items[0].exerciseId).toBe(BENCH);
  });

  it('un ejercicio nuevo repetido en la rutina se crea una sola vez', async () => {
    const own = await createExercise('Press Svend', 'pecho');
    const it = { exerciseId: own.id, sets: 3, reps: '10' };
    const r = await createRoutine({ name: 'A', groups: [], items: [it, it] });
    const shared = await link(r.id);
    await newPhone();
    const saved = await saveShared(shared);
    expect(saved.items[0].exerciseId).toBe(saved.items[1].exerciseId);
  });

  it('no la duplica si ya está, aunque se toque dos veces a la vez', async () => {
    const own = await createExercise('Press Svend', 'pecho');
    const r = await createRoutine({ name: 'A', groups: ['pecho'], items: [{ exerciseId: own.id, sets: 3, reps: '10' }] });
    const shared = await link(r.id);
    // Quien la mandó abre su propio enlace.
    expect(await previewShared(shared)).toMatchObject({ saved: { id: r.id }, changed: false });

    await newPhone();
    const [a, b] = await Promise.all([saveShared(shared), saveShared(shared)]);
    expect(b.id).toBe(a.id);
    expect(await listRoutines()).toHaveLength(1);
    expect(await previewShared(shared)).toMatchObject({ saved: { id: a.id }, changed: false });
  });

  it('reconoce su copia aunque la haya cambiado, y deja guardar también la del enlace', async () => {
    const r = await createRoutine({ name: 'A', groups: [], items: [{ exerciseId: BENCH, sets: 3, reps: '10' }] });
    const shared = await link(r.id);
    await newPhone();
    const mine = await saveShared(shared);
    await updateRoutine(mine.id, { name: 'La mía', groups: [], items: [{ exerciseId: BENCH, sets: 5, reps: '5' }] });
    expect(await previewShared(shared)).toMatchObject({ saved: { id: mine.id }, changed: true });

    const second = await saveShared(shared);
    expect(second.id).not.toBe(mine.id);
    expect(await getRoutine(mine.id)).toMatchObject({ name: 'La mía' });
    expect(await previewShared(shared)).toMatchObject({ saved: { id: second.id }, changed: false });
  });

  it('una copia que se vuelve a compartir se sigue reconociendo, y si se borró se puede guardar de nuevo', async () => {
    const r = await createRoutine({ name: 'A', groups: [], items: [{ exerciseId: BENCH, sets: 3, reps: '10' }] });
    const shared = await link(r.id);
    await newPhone();
    const copy = await saveShared(shared);
    expect((await link(copy.id)).key).toBe(shared.key);
    await deleteRoutine(copy.id);
    expect((await previewShared(shared)).saved).toBeUndefined();
    expect((await saveShared(shared)).id).not.toBe(copy.id);
  });
});
