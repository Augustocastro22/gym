// Sincronización entre el celular y la nube, sin depender de Supabase (se prueba con una nube de mentira).
//
// - Subir: lo que cambió en el celular desde la última subida. La nube solo lo guarda si es más nuevo.
// - Bajar: lo que llegó a la nube desde la última bajada. El celular solo lo guarda si es más nuevo.
// Los dos cortes tienen un margen para atrás: volver a mandar algo no cambia nada.

import { SYNCED_KINDS, db, ensureDefaults, getMeta, mergeRecords, setMeta, syncedTable, tidyExercises, type Kind } from './db';
import type { Base } from './types';

export interface PushRow {
  kind: Kind;
  id: string;
  updatedAt: string;
  data: Base;
}

export interface PulledRow {
  kind: Kind;
  data: Base;
  /** Cuándo llegó a la nube, con la hora de la nube. */
  syncedAt: string;
}

export interface Remote {
  push(rows: PushRow[]): Promise<void>;
  /** Todo lo que llegó a la nube después de `since` (o todo, si es null). */
  pull(since: string | null): Promise<PulledRow[]>;
}

export interface SyncResult {
  pushed: number;
  pulled: number;
}

const PUSH_MARGIN_MS = 10 * 60_000; // por si el reloj del celular se movió un poco para atrás
const PULL_MARGIN_MS = 2 * 60_000; // por si algo terminó de guardarse en la nube con un poco de demora
const CHUNK = 500;

const minus = (iso: string, ms: number) => new Date(Date.parse(iso) - ms).toISOString();

/** Mientras se guarda lo que bajó de la nube, para que eso no cuente como un cambio del celular. */
export let applyingRemote = false;

/**
 * Deja el celular a nombre de una cuenta. Si antes lo usaba otra, borra de acá lo de esa cuenta
 * (sigue en la nube) para que no se mezclen. Lo cargado antes de tener cuenta pasa a la primera que entra.
 */
export async function claimPhone(userId: string): Promise<void> {
  const before = await getMeta('sync:user');
  if (before === userId) return;
  if (before) {
    const tables = [...SYNCED_KINDS.map(syncedTable), db.photos, db.meta];
    await db.transaction('rw', tables, async () => {
      for (const table of tables) await table.clear();
    });
    await ensureDefaults();
  }
  await setMeta('sync:user', userId);
}

export async function syncOnce(remote: Remote, userId: string): Promise<SyncResult> {
  await claimPhone(userId);

  // Subir
  const pushedUpTo = await getMeta('sync:pushedUpTo');
  const rows: PushRow[] = [];
  for (const kind of SYNCED_KINDS) {
    const table = syncedTable(kind);
    const changed = pushedUpTo
      ? await table.where('updatedAt').above(minus(pushedUpTo, PUSH_MARGIN_MS)).toArray()
      : await table.toArray();
    for (const data of changed) rows.push({ kind, id: data.id, updatedAt: data.updatedAt, data });
  }
  for (let i = 0; i < rows.length; i += CHUNK) await remote.push(rows.slice(i, i + CHUNK));
  const newestPushed = rows.reduce((max, r) => (r.updatedAt > max ? r.updatedAt : max), pushedUpTo ?? '');
  if (newestPushed) await setMeta('sync:pushedUpTo', newestPushed);

  // Bajar
  const pulledUpTo = await getMeta('sync:pulledUpTo');
  const pulled = await remote.pull(pulledUpTo ? minus(pulledUpTo, PULL_MARGIN_MS) : null);
  const byKind = new Map<Kind, Base[]>();
  for (const row of pulled) {
    if (!SYNCED_KINDS.includes(row.kind)) continue;
    byKind.set(row.kind, [...(byKind.get(row.kind) ?? []), row.data]);
  }
  let changed = 0;
  applyingRemote = true;
  try {
    const r = await mergeRecords([...byKind.entries()]);
    changed = r.added + r.updated;
  } finally {
    applyingRemote = false;
  }
  // Lo que se acomoda acá sí es un cambio del celular: se sube en la próxima.
  if (changed > 0) await tidyExercises();
  const newestPulled = pulled.reduce(
    (max, r) => (Date.parse(r.syncedAt) > Date.parse(max) ? r.syncedAt : max),
    pulledUpTo ?? new Date(0).toISOString(),
  );
  if (pulled.length > 0) await setMeta('sync:pulledUpTo', new Date(Date.parse(newestPulled)).toISOString());

  return { pushed: rows.length, pulled: changed };
}
