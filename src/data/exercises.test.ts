// Ejercicios que trae la app, otros nombres, y unir repetidos sin perder series.
import 'fake-indexeddb/auto';
// @ts-expect-error la app no usa los tipos de Node; esto corre solo en las pruebas
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  SYNCED_KINDS,
  acceptSuggestion,
  addSet,
  createExercise,
  createRoutine,
  db,
  ensureDefaults,
  getRoutine,
  learnName,
  listExercises,
  mergeExercises,
  nameSuggestions,
  rejectSuggestion,
  renameExercise,
  setMeta,
  setPhoto,
  setsForExercise,
  startWorkout,
  syncedTable,
  tidyExercises,
} from './db';
import { CATALOG, catalogOf, otherNames, seedId } from './defaults';
import { equipmentOf } from './equipment';
import { matchExercise } from '../lib/matchExercise';

beforeEach(async () => {
  await Promise.all([...SYNCED_KINDS.map((k) => syncedTable(k).clear()), db.photos.clear(), db.meta.clear()]);
});

/** Un celular con la versión 1: tiene la lista vieja y ya no la vuelve a cargar. */
async function oldPhone() {
  await ensureDefaults();
  const added = CATALOG.filter((e) => ['Remo Hammer', 'Curl alternado en banco inclinado', 'Plancha', 'Gemelos sentado'].includes(e.name));
  await db.exercises.bulkDelete(added.map((e) => e.id));
  await setMeta('seed:exercises', '1');
}

const names = async () => (await listExercises()).map((e) => e.name);
const byName = async (name: string) => (await listExercises()).find((e) => e.name === name)!;

describe('catálogo', () => {
  it('ningún nombre está en dos ejercicios', () => {
    const all = CATALOG.flatMap((e) => [e.name, ...e.aka].map(seedId));
    expect(all.filter((n, i) => all.indexOf(n) !== i)).toEqual([]);
  });

  it('cada otro nombre lleva a su ejercicio', () => {
    for (const e of CATALOG) for (const n of [e.name, ...e.aka]) expect([n, matchExercise(n, CATALOG)?.name]).toEqual([n, e.name]);
  });

  it('cada dibujo existe, nombra al autor y no sobra ninguno', () => {
    const arts = CATALOG.flatMap((e) => (e.art ? [`${e.art}.svg`, `${e.art}.mini.svg`] : []));
    for (const a of arts) {
      expect(existsSync(`public/ejercicios/${a}`), a).toBe(true);
      expect(readFileSync(`public/ejercicios/${a}`, 'utf8')).toContain('CC BY-SA 4.0');
    }
    expect(readdirSync('public/ejercicios').filter((f: string) => f.endsWith('.svg')).sort()).toEqual([...arts].sort());
  });

  it('un ejercicio de la app se reconoce aunque se le cambie el nombre', () => {
    expect(catalogOf({ id: 'seed-prensa', name: 'La de piernas' })?.art).toBe('leg-press');
    expect(otherNames({ id: 'x', name: 'Depresiones' })).toContain('Pullover en polea');
  });
});

describe('ejercicios nuevos en un celular que ya se usaba', () => {
  it('se agregan los que faltan, con su equipo, una sola vez', async () => {
    await oldPhone();
    const before = (await names()).length;
    await ensureDefaults();
    expect((await names()).length).toBe(before + 4);
    expect(equipmentOf(await byName('Remo Hammer'))).toBe('discos');
    await ensureDefaults();
    expect((await names()).length).toBe(before + 4);
  });

  it('no revive lo borrado ni pisa lo renombrado', async () => {
    await oldPhone();
    await renameExercise('seed-prensa', 'Prensa del fondo');
    await db.exercises.update('seed-hip-thrust', { deleted: 1 });
    await ensureDefaults();
    expect(await names()).toContain('Prensa del fondo');
    expect(await names()).not.toContain('Prensa');
    expect(await names()).not.toContain('Hip thrust');
  });

  it('no duplica uno que la persona ya creó con otro nombre: ofrece renombrarlo y conserva las series', async () => {
    await oldPhone();
    const w = await startWorkout('2026-12-30', ['espalda']);
    const mine = await createExercise('Remmo Hammer', 'espalda');
    await addSet(w, mine.id, 10, 15);
    await ensureDefaults();
    expect(await names()).not.toContain('Remo Hammer');

    const [s, ...rest] = await nameSuggestions();
    expect(rest).toEqual([]);
    expect(s).toMatchObject({ exercise: { id: mine.id }, entry: { name: 'Remo Hammer' }, existing: undefined });
    await acceptSuggestion(s);
    expect((await byName('Remo Hammer')).id).toBe(mine.id);
    expect(await setsForExercise(mine.id)).toHaveLength(1);
    expect(await nameSuggestions()).toEqual([]);
    expect(matchExercise('Remmo Hammer', await listExercises())?.id).toBe(mine.id);
  });

  it('si el de la app ya estaba, ofrece unirlos', async () => {
    await ensureDefaults();
    const w = await startWorkout('2026-12-30', ['espalda']);
    const mine = await createExercise('Depresiones', 'espalda');
    await addSet(w, mine.id, 5, 15);
    const [s] = await nameSuggestions();
    expect(s.existing?.name).toBe('Pullover en polea');
    await acceptSuggestion(s);
    expect(await names()).not.toContain('Depresiones');
    expect(await setsForExercise('seed-pullover-en-polea')).toMatchObject([{ weight: 5, reps: 15, unit: 'kg' }]);
  });

  it('si la persona dice que no es el mismo, no pregunta más y agrega el de la app', async () => {
    await oldPhone();
    const mine = await createExercise('Remmo Hammer', 'espalda');
    await ensureDefaults();
    await rejectSuggestion((await nameSuggestions())[0]);
    expect(await nameSuggestions()).toEqual([]);
    expect(await names()).toEqual(expect.arrayContaining(['Remmo Hammer', 'Remo Hammer']));
    expect((await db.exercises.get(mine.id))?.name).toBe('Remmo Hammer');
  });
});

describe('unir dos ejercicios', () => {
  it('junta series, rutinas, nombres y foto', async () => {
    const a = await createExercise('Vuelos A', 'hombros');
    const b = await createExercise('Vuelos B', 'hombros');
    const w = await startWorkout('2026-12-30', ['hombros']);
    await addSet(w, a.id, 5, 12);
    await addSet(w, b.id, 6, 10);
    await addSet(w, a.id, 7, 8);
    await setPhoto(b.id, { bytes: new ArrayBuffer(3), type: 'image/jpeg' });
    const item = { sets: 4, reps: '10' };
    const both = await createRoutine({ name: 'Las dos', groups: ['hombros'], items: [{ ...item, exerciseId: b.id }, { ...item, exerciseId: a.id }] });

    await mergeExercises(b.id, a.id);
    const sets = (await setsForExercise(a.id)).sort((x, y) => x.order - y.order);
    expect(sets.map((s) => s.order)).toEqual([1, 2, 3]);
    expect(sets.map((s) => s.weight).sort()).toEqual([5, 6, 7]);
    expect(await setsForExercise(b.id)).toEqual([]);
    expect((await getRoutine(both.id))?.items.map((i) => i.exerciseId)).toEqual([a.id]);
    const kept = (await db.exercises.get(a.id))!;
    expect(kept.aliases).toEqual(['Vuelos B']);
    expect(await db.photos.get(kept.photoId!)).toMatchObject({ pending: 'subir' });
    expect(await db.exercises.get(b.id)).toMatchObject({ deleted: 1, mergedInto: a.id });
  });

  it('lo que otro celular cargó en el que se unió pasa al que quedó', async () => {
    const a = await createExercise('Vuelos A', 'hombros');
    const b = await createExercise('Vuelos B', 'hombros');
    const c = await createExercise('Vuelos C', 'hombros');
    await mergeExercises(b.id, a.id);
    await mergeExercises(a.id, c.id);
    const w = await startWorkout('2026-12-31', ['hombros']);
    await addSet(w, b.id, 6, 10); // llegó de la nube, cargada sin saber que se había unido
    await tidyExercises();
    expect(await setsForExercise(c.id)).toHaveLength(1);
  });

  it('un celular nuevo no deja repetido el que la persona creó con el mismo nombre', async () => {
    await ensureDefaults();
    await db.exercises.add({ id: 'mio', name: 'Remo hammer', group: 'espalda', createdAt: 'x', updatedAt: '2026-12-30', deleted: 0 });
    await tidyExercises();
    expect((await listExercises()).filter((e) => seedId(e.name) === 'seed-remo-hammer').map((e) => e.id)).toEqual(['mio']);
  });

  it('pero si el de la app ya tiene series, no lo toca', async () => {
    await ensureDefaults();
    const w = await startWorkout('2026-12-30', ['espalda']);
    await addSet(w, 'seed-remo-hammer', 10, 10);
    await db.exercises.add({ id: 'mio', name: 'Remo hammer', group: 'espalda', createdAt: 'x', updatedAt: '2026-12-30', deleted: 0 });
    await tidyExercises();
    expect((await db.exercises.get('seed-remo-hammer'))?.deleted).toBe(0);
  });
});

describe('aprender otros nombres', () => {
  it('recuerda el que se eligió a mano, y si se corrige deja el último', async () => {
    await ensureDefaults();
    await learnName('seed-prensa', 'La máquina grande');
    expect(matchExercise('la maquina GRANDE', await listExercises())?.id).toBe('seed-prensa');
    await learnName('seed-sentadilla-hack', 'La máquina grande');
    expect(matchExercise('La máquina grande', await listExercises())?.id).toBe('seed-sentadilla-hack');
    expect((await db.exercises.get('seed-prensa'))?.aliases).toEqual([]);
  });

  it('cambiar un ejercicio por otro a propósito no le cambia el nombre', async () => {
    await ensureDefaults();
    await learnName('seed-aperturas-con-mancuernas', 'Peck deck');
    expect(matchExercise('Peck deck', await listExercises())?.id).toBe('seed-peck-deck');
  });

  it('no guarda un renglón que se separó mal', async () => {
    await ensureDefaults();
    await learnName('seed-prensa', 'La grande 4 12-12-10-10');
    expect((await db.exercises.get('seed-prensa'))?.aliases).toBeUndefined();
  });

  it('no guarda lo que ya reconocía', async () => {
    await ensureDefaults();
    await learnName('seed-vuelos-laterales', 'Elevaciones laterales');
    expect((await db.exercises.get('seed-vuelos-laterales'))?.aliases).toBeUndefined();
  });
});
