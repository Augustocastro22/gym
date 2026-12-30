import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  SYNCED_KINDS,
  addSet,
  createExercise,
  db,
  deleteCombo,
  deleteSet,
  ensureDefaults,
  getMeta,
  listCombos,
  listExercises,
  renameExercise,
  setsForWorkout,
  startWorkout,
  syncedTable,
  updateSet,
} from './db';
import { claimPhone, syncOnce, type PulledRow, type PushRow, type Remote } from './sync';
import type { Base } from './types';

/** Nube de mentira que se comporta como la tabla `records` y la función `push_records`. */
class FakeCloud implements Remote {
  rows = new Map<string, PulledRow & { updatedAt: string }>();
  pushes: PushRow[][] = [];
  private clock = Date.parse('2026-12-18T10:00:00Z');

  async push(rows: PushRow[]) {
    this.pushes.push(rows);
    for (const r of rows) {
      const key = `${r.kind}:${r.id}`;
      const current = this.rows.get(key);
      if (current && current.updatedAt >= r.updatedAt) continue;
      this.clock += 1000;
      const data = JSON.parse(JSON.stringify(r.data));
      this.rows.set(key, { kind: r.kind, data, updatedAt: r.updatedAt, syncedAt: new Date(this.clock).toISOString() });
    }
  }

  async pull(since: string | null) {
    return [...this.rows.values()]
      .filter((r) => since === null || r.syncedAt > since)
      .sort((a, b) => a.syncedAt.localeCompare(b.syncedAt));
  }

  /** Para simular que un registro cambió desde otro celular. */
  putFromOtherPhone(kind: PulledRow['kind'], data: Base, minutesLater = 60) {
    this.clock += minutesLater * 60_000;
    this.rows.set(`${kind}:${data.id}`, { kind, data, updatedAt: data.updatedAt, syncedAt: new Date(this.clock).toISOString() });
  }
}

async function wipePhone() {
  await Promise.all([...SYNCED_KINDS.map((k) => syncedTable(k).clear()), db.meta.clear()]);
}

beforeEach(wipePhone);

describe('sincronización', () => {
  it('la primera vez sube todo y después solo lo que cambió', async () => {
    const cloud = new FakeCloud();
    const press = await createExercise('Press banca con barra', 'pecho');
    const w = await startWorkout('2026-12-18', ['pecho']);
    await addSet(w, press.id, 40, 10);

    expect(await syncOnce(cloud, 'u1')).toMatchObject({ pushed: 3 });
    expect(cloud.rows.size).toBe(3);

    await addSet(w, press.id, 40, 8);
    await syncOnce(cloud, 'u1');
    // Lo nuevo seguro se sube; lo viejo, como mucho una vez más por el margen.
    expect(cloud.rows.size).toBe(4);
    const last = cloud.pushes[cloud.pushes.length - 1];
    expect(last.some((r) => r.kind === 'sets' && (r.data as { reps?: number }).reps === 8)).toBe(true);
  });

  it('un celular nuevo baja todo lo de la nube', async () => {
    const cloud = new FakeCloud();
    const press = await createExercise('Press banca con barra', 'pecho');
    const w = await startWorkout('2026-12-18', ['pecho']);
    await addSet(w, press.id, 40, 10);
    await addSet(w, press.id, 42.5, 8);
    await syncOnce(cloud, 'u1');

    await wipePhone(); // otro celular, vacío
    const r = await syncOnce(cloud, 'u1');
    expect(r.pulled).toBe(4);
    expect((await setsForWorkout(w.id)).map((s) => [s.weight, s.reps])).toEqual([
      [40, 10],
      [42.5, 8],
    ]);
  });

  it('un celular nuevo no pisa lo que se renombró o borró de lo que trae la app', async () => {
    const cloud = new FakeCloud();
    await ensureDefaults();
    const [combo] = await listCombos();
    const exercise = (await listExercises())[0];
    await renameExercise(exercise.id, 'Mi nombre');
    await deleteCombo(combo.id);
    await syncOnce(cloud, 'u1');

    await wipePhone(); // celular nuevo: carga lo que trae la app y después sincroniza
    await ensureDefaults();
    await syncOnce(cloud, 'u1');
    expect((await db.exercises.get(exercise.id))?.name).toBe('Mi nombre');
    expect((await listCombos()).some((c) => c.id === combo.id)).toBe(false);
  });

  it('si cambió en los dos lados, queda lo más nuevo', async () => {
    const cloud = new FakeCloud();
    const press = await createExercise('Press banca con barra', 'pecho');
    const w = await startWorkout('2026-12-18', ['pecho']);
    const s = await addSet(w, press.id, 40, 10);
    await syncOnce(cloud, 'u1');

    // Otro celular lo cambió después: gana la nube.
    const later = { ...s, reps: 12, updatedAt: '2099-01-01T00:00:00.000Z' } as Base;
    cloud.putFromOtherPhone('sets', later);
    await syncOnce(cloud, 'u1');
    expect((await db.sets.get(s.id))?.reps).toBe(12);

    // Otro celular manda algo más viejo: queda lo del celular.
    cloud.putFromOtherPhone('sets', { ...s, reps: 3, updatedAt: '2000-01-01T00:00:00.000Z' } as Base);
    await syncOnce(cloud, 'u1');
    expect((await db.sets.get(s.id))?.reps).toBe(12);
  });

  it('lo que se edita o borra en el celular llega a la nube', async () => {
    const cloud = new FakeCloud();
    const press = await createExercise('Press banca con barra', 'pecho');
    const w = await startWorkout('2026-12-18', ['pecho']);
    const s1 = await addSet(w, press.id, 40, 10);
    const s2 = await addSet(w, press.id, 40, 10);
    await syncOnce(cloud, 'u1');

    await new Promise((r) => setTimeout(r, 5));
    await updateSet(s2.id, 45, 6);
    await deleteSet(s1.id);
    await syncOnce(cloud, 'u1');

    const inCloud = (id: string) => cloud.rows.get(`sets:${id}`)?.data as Base & { weight: number; order: number };
    expect(inCloud(s1.id).deleted).toBe(1);
    expect(inCloud(s2.id)).toMatchObject({ weight: 45, order: 1 });
  });

  it('lo cargado antes de tener cuenta pasa a la primera que entra', async () => {
    const press = await createExercise('Press banca con barra', 'pecho');
    await claimPhone('a');
    expect(await db.exercises.get(press.id)).toBeDefined();
  });

  it('si entra otra persona en el celular, no se mezclan los datos', async () => {
    const [cloudA, cloudB] = [new FakeCloud(), new FakeCloud()];
    await ensureDefaults();
    const press = await createExercise('Ejercicio de A', 'pecho');
    const w = await startWorkout('2026-12-18', ['pecho']);
    await addSet(w, press.id, 40, 10);
    await syncOnce(cloudA, 'a');

    await syncOnce(cloudB, 'b');
    expect(cloudB.rows.has(`exercises:${press.id}`)).toBe(false);
    expect([...cloudB.rows.values()].some((r) => r.kind === 'workouts' || r.kind === 'sets')).toBe(false);
    expect(await db.sets.count()).toBe(0);
    expect((await listExercises()).length).toBeGreaterThan(10); // arranca con los que trae la app

    // Vuelve la primera persona: recupera lo suyo de la nube.
    await syncOnce(cloudA, 'a');
    expect(await setsForWorkout(w.id)).toHaveLength(1);
    expect(await getMeta('sync:user')).toBe('a');
  });
});
