// La rutina es el conjunto de sus días: juntarlos, compartirlos en un enlace y recibirlos.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { createPlan, createRoutine, db, deleteRoutine, ensureDefaults, listRoutines, planIdOf, previewShared, routineToShare, saveSharedDays, updateRoutine } from './db';
import { groupPlans } from './plans';
import type { Routine } from './types';
import { decodeDays, encodeDays } from '../lib/shareLink';

async function newPhone() {
  await Promise.all(db.tables.map((t) => t.clear()));
  await ensureDefaults();
}
beforeEach(newPhone);

const draft = (name: string) => ({ name, groups: [], items: [{ exerciseId: 'seed-press-banca-con-barra', sets: 4, reps: '10' }] });
const names = async () => groupPlans(await listRoutines()).map((p) => p.days.map((d) => d.name));
const link = async (days: Routine[]) => decodeDays(await encodeDays((await Promise.all(days.map((d) => routineToShare(d.id)))).map((d) => d!)));

describe('días de una rutina', () => {
  it('los que se cargan juntos quedan juntos, y una suelta queda sola', async () => {
    await createPlan(['Día 1', 'Día 2', 'Día 3'].map(draft));
    await createPlan([draft('Suelta')]);
    expect(await names()).toEqual([['Día 1', 'Día 2', 'Día 3'], ['Suelta']]);
  });

  it('junta los que se cargaron antes de que existieran las rutinas de varios días', async () => {
    const at = async (name: string, createdAt: string) => db.routines.update((await createRoutine(draft(name))).id, { createdAt });
    await at('Vieja', '2026-12-20T10:00:00.000Z');
    await at('Día 1', '2026-12-30T19:20:00.000Z');
    await at('Día 2', '2026-12-30T19:20:00.040Z');
    await at('Día 3', '2026-12-30T19:20:01.100Z');
    await at('Otra', '2026-12-30T19:21:00.000Z');
    expect(await names()).toEqual([['Vieja'], ['Día 1', 'Día 2', 'Día 3'], ['Otra']]);
    // Al sumarle un día quedan unidos de verdad.
    const day = (await listRoutines()).find((r) => r.name === 'Día 2')!;
    await createRoutine(draft('Día 4'), { planId: await planIdOf(day.id) });
    expect(await names()).toEqual([['Vieja'], ['Día 1', 'Día 2', 'Día 3', 'Día 4'], ['Otra']]);
  });

  it('borrar un día deja los demás juntos', async () => {
    const days = await createPlan(['Día 1', 'Día 2', 'Día 3'].map(draft));
    await deleteRoutine(days[0].id);
    expect(await names()).toEqual([['Día 2', 'Día 3']]);
  });
});

describe('compartir varios días', () => {
  it('llegan juntos y en orden, y guardarlos dos veces no los repite', async () => {
    const shared = await link(await createPlan(['Día 1', 'Día 2', 'Día 3'].map(draft)));
    await newPhone();
    await createRoutine(draft('Mía'));
    await saveSharedDays(shared);
    expect(await names()).toEqual([['Mía'], ['Día 1', 'Día 2', 'Día 3']]);
    await saveSharedDays(shared);
    expect(await listRoutines()).toHaveLength(4);
  });

  it('los días que faltaban se suman a la rutina que ya se tenía', async () => {
    const days = await createPlan(['Día 1', 'Día 2', 'Día 3'].map(draft));
    const [part, all] = [await link(days.slice(0, 1)), await link(days)];
    await newPhone();
    const [own] = await saveSharedDays(part);
    const previews = await Promise.all(all.map(previewShared));
    expect(previews.map((p) => !!p.saved)).toEqual([true, false, false]);
    await saveSharedDays(all.slice(1), own.id);
    expect(await names()).toEqual([['Día 1', 'Día 2', 'Día 3']]);
  });

  it('los que cambiaron se guardan como otra rutina, sin tocar la que se tenía', async () => {
    const days = await createPlan(['Día 1', 'Día 2'].map(draft));
    const before = await link(days);
    for (const d of days) await updateRoutine(d.id, { ...draft(d.name), items: [{ ...draft('').items[0], reps: '8' }] });
    const after = await link(days);
    await newPhone();
    await saveSharedDays(before);
    expect((await Promise.all(after.map(previewShared))).every((p) => p.changed)).toBe(true);
    await saveSharedDays(after);
    expect(await names()).toEqual([['Día 1', 'Día 2'], ['Día 1', 'Día 2']]);
  });
});
