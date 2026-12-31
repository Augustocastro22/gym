// Con barra o discos: un lado o el total, y el peso de la barra.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { groupByDate, kgEquivalent, summarizeSets } from '../lib/stats';
import { buildRows, previousText } from '../lib/setRows';
import { addSet, applyBar, convertLoad, createExercise, db, ensureDefaults, getExercise, setBar, setEquipment, setLoad, setsForExercise, startWorkout } from './db';
import { CATALOG } from './defaults';
import { kgOf, loadFor, withLoads } from './equipment';

const BENCH = 'seed-press-banca-con-barra';

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()));
  await ensureDefaults();
});

const sets = async (id = BENCH) => withLoads((await setsForExercise(id)).sort((a, b) => a.order - b.order), (await getExercise(id))!);

describe('qué se anota', () => {
  it('un lado con barra y en las máquinas que se cargan de los dos lados', () => {
    const load = (name: string) => loadFor(CATALOG.find((e) => e.name === name)!);
    for (const n of ['Press banca con barra', 'Hip thrust', 'Prensa', 'Sentadilla hack', 'Remo Hammer', 'Press inclinado Hammer']) expect(load(n), n).toBe('lado');
    for (const n of ['Plancha', 'Espinales', 'Remo con barra T', 'Vuelos frontales con disco', 'Dominadas australianas', 'Curl martillo', 'Peck deck'])
      expect(load(n), n).toBe('total');
  });

  it('manda lo que eligió la persona', async () => {
    await setLoad(BENCH, 'total');
    expect(loadFor((await getExercise(BENCH))!)).toBe('total');
    await setEquipment(BENCH, 'mancuernas');
    await setLoad(BENCH, 'lado');
    expect(loadFor((await getExercise(BENCH))!)).toBe('total'); // con mancuernas no se elige
  });
});

describe('cuánto pesa', () => {
  it('suma los dos lados y la barra', () => {
    expect(kgOf({ weight: 20, load: 'lado' })).toBe(40);
    expect(kgOf({ weight: 20, load: 'lado', barWeight: 20 })).toBe(60);
    expect(kgOf({ weight: 60, load: 'total', barWeight: 20 })).toBe(60);
    expect(kgOf({ weight: 45, unit: 'lb', load: 'lado', barWeight: 20 })).toBeCloseTo(60.8, 1);
    expect(kgOf({ weight: 8, unit: 'ladrillos', load: 'lado', plateWeight: 5 })).toBe(40);
  });

  it('cada serie recuerda la barra de ese día, y las de antes son de un lado', async () => {
    const w = await startWorkout('2026-12-30', ['pecho']);
    const old = await addSet(w, BENCH, 15, 10);
    await db.sets.update(old.id, { load: undefined });
    await addSet(w, BENCH, 20, 10);
    await setBar(BENCH, 20, 'kg');
    await addSet(w, BENCH, 20, 8);
    expect((await sets()).map(kgOf)).toEqual([30, 40, 60]);
    await applyBar(BENCH);
    expect((await sets()).map(kgOf)).toEqual([50, 60, 60]);
    await setBar(BENCH, 15, 'kg');
    await applyBar(BENCH);
    expect((await sets()).map(kgOf)).toEqual([50, 60, 60]);
    await applyBar(BENCH, true);
    expect((await sets()).map(kgOf)).toEqual([45, 55, 55]);
  });

  it('corrige las que eran el total, y al revés', async () => {
    const w = await startWorkout('2026-12-30', ['pecho']);
    await setBar(BENCH, 20, 'kg');
    const old = await addSet(w, BENCH, 60, 10);
    await db.sets.update(old.id, { load: undefined, barWeight: undefined });
    await convertLoad(BENCH, 'total');
    expect((await sets()).map(kgOf)).toEqual([60]);
    await convertLoad(BENCH, 'lado');
    expect((await sets()).map(kgOf)).toEqual([140]);
  });

  it('con mancuernas no guarda nada de esto', async () => {
    const e = await createExercise('Curl nuevo', 'biceps', 'mancuernas');
    const s = await addSet(await startWorkout('2026-12-30', ['biceps']), e.id, 10, 10);
    expect(s).not.toHaveProperty('load');
    expect(summarizeSets(await sets(e.id))).toBe('10 kg × 10');
  });
});

describe('cómo se muestra', () => {
  const s = (order: number, weight: number, more = {}) => ({ date: '2026-12-30', order, weight, reps: 10, load: 'lado' as const, ...more });

  it('dice que es por lado, y el total aparte', () => {
    const day = [s(1, 20, { barWeight: 20 }), s(2, 25, { barWeight: 20 })];
    expect(summarizeSets(day.slice(0, 1))).toBe('20 kg por lado × 10');
    expect(summarizeSets(day)).toBe('20×10 / 25×10 kg por lado');
    expect(summarizeSets([s(1, 20), s(2, 60, { load: 'total' })])).toBe('20 kg por lado × 10 / 60 kg × 10');
    expect(kgEquivalent(day)).toBe('60 a 70 kg');
    expect(groupByDate(day)[0]).toMatchObject({ volume: 1300, unit: 'kg' });
  });

  it('la barra sola es peso', () => {
    expect(groupByDate([s(1, 0, { barWeight: 20 })])[0]).toMatchObject({ volume: 200, unit: 'kg' });
  });

  it('no sugiere el total como si fuera un lado', async () => {
    const w = await startWorkout('2026-12-28', ['pecho']);
    await setLoad(BENCH, 'total');
    await addSet(w, BENCH, 60, 10);
    const last = await sets();
    expect(buildRows({ sets: [], last, count: 1, unit: 'kg', drafts: {}, load: 'lado' })[0].weight).toBe('');
    expect(buildRows({ sets: [], last, count: 1, unit: 'kg', drafts: {}, load: 'total' })[0].weight).toBe('60');
    expect(previousText(last[0], 'kg', 'lado')).toBe('60 total × 10');
    expect(previousText(last[0], 'kg', 'total')).toBe('60 × 10');
  });
});
