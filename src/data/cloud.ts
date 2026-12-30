// Conexión con Supabase: entrar con un código por email y sincronizar sola.
// La app nunca espera a la nube: todo se guarda primero en el celular.

import { useSyncExternalStore } from 'react';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_KEY, SUPABASE_URL } from './cloudConfig';
import { SYNCED_KINDS, getMeta, setMeta, syncedTable, type Kind } from './db';
import { applyingRemote, syncOnce, type PulledRow, type Remote } from './sync';

export type CloudStatus = 'off' | 'loading' | 'signed-out' | 'syncing' | 'synced' | 'offline' | 'error';

export interface CloudState {
  status: CloudStatus;
  email?: string;
  lastSync?: string;
  error?: string;
}

// ---------- Estado, para mostrarlo en pantalla ----------

let state: CloudState = { status: SUPABASE_URL && SUPABASE_KEY ? 'loading' : 'off' };
const listeners = new Set<() => void>();

function setState(next: Partial<CloudState>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

export function useCloud(): CloudState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

// ---------- Supabase ----------

let client: SupabaseClient | null = null;
let userId: string | null = null;

/** Postgres manda la hora con microsegundos; algunos navegadores no la entienden así. */
function toIso(s: string): string {
  return new Date(Date.parse(s.replace(' ', 'T').replace(/(\.\d{3})\d+/, '$1'))).toISOString();
}

const remote: Remote = {
  async push(rows) {
    const { error } = await client!.rpc('push_records', { rows });
    if (error) throw error;
  },
  async pull(since) {
    const out: PulledRow[] = [];
    const page = 1000;
    for (let from = 0; ; from += page) {
      let q = client!
        .from('records')
        .select('kind, data, synced_at')
        .order('synced_at')
        .order('kind')
        .order('id')
        .range(from, from + page - 1);
      if (since) q = q.gt('synced_at', since);
      const { data, error } = await q;
      if (error) throw error;
      for (const r of data) out.push({ kind: r.kind as Kind, data: r.data, syncedAt: toIso(r.synced_at) });
      if (data.length < page) return out;
    }
  },
};

function friendlyError(e: unknown): string {
  const err = e as { message?: string; code?: string; status?: number };
  const msg = err?.message ?? String(e);
  if (/expired|invalid/i.test(msg) && /token|otp/i.test(msg)) return 'El código no es correcto o ya venció. Pedí uno nuevo.';
  if (err?.status === 429 || /rate limit|security purposes/i.test(msg)) return 'Pediste muchos códigos seguidos. Esperá unos minutos y probá de nuevo.';
  if (/not authorized|not allowed/i.test(msg)) return 'Supabase no deja mandar códigos a este email. Tiene que ser el email de tu cuenta de Supabase.';
  if (/signups? not allowed|signup.*disabled/i.test(msg)) return 'Este email no tiene cuenta en la app.';
  if (/fetch|network|load failed/i.test(msg) || !navigator.onLine) return 'No se pudo conectar con la nube. Revisá tu conexión a internet.';
  if (/function .*push_records|relation .*records|does not exist|schema cache/i.test(msg)) return 'Faltan las tablas en Supabase (supabase/schema.sql).';
  return `No se pudo sincronizar: ${msg}`;
}

// ---------- Sincronización automática ----------

let timer: number | undefined;
let running = false;
let again = false;

/** Pide una sincronización. Si llegan varios cambios seguidos, se juntan en una sola. */
export function requestSync(delayMs = 0): void {
  if (!client || !userId) return;
  window.clearTimeout(timer);
  timer = window.setTimeout(runSync, delayMs);
}

async function runSync() {
  if (!client || !userId) return;
  if (running) {
    again = true;
    return;
  }
  if (!navigator.onLine) return setState({ status: 'offline' });
  running = true;
  setState({ status: 'syncing', error: undefined });
  try {
    await syncOnce(remote, userId);
    const lastSync = new Date().toISOString();
    await setMeta('sync:lastSyncAt', lastSync);
    setState({ status: 'synced', lastSync });
  } catch (e) {
    const error = friendlyError(e);
    setState({ status: navigator.onLine ? 'error' : 'offline', error });
  } finally {
    running = false;
    if (again) {
      again = false;
      requestSync(1000);
    }
  }
}

function onSession(session: { user: { id: string; email?: string } } | null) {
  const before = userId;
  userId = session?.user.id ?? null;
  if (!userId) return setState({ status: 'signed-out', email: undefined });
  if (before === userId) return setState({ email: session!.user.email });
  setState({ email: session!.user.email, status: 'syncing' });
  requestSync();
}

/** Se llama una vez al abrir la app. */
export function initCloud(): void {
  if (!SUPABASE_URL || !SUPABASE_KEY || client) return;
  client = createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'gym-auth' },
  });
  client.auth.onAuthStateChange((_event, session) => onSession(session));
  void getMeta('sync:lastSyncAt').then((v) => v && !state.lastSync && setState({ lastSync: v }));

  // Cada cambio en el celular se sube a los pocos segundos.
  for (const kind of SYNCED_KINDS) {
    const table = syncedTable(kind);
    const changed = () => {
      if (!applyingRemote) requestSync(3000);
    };
    table.hook('creating', changed);
    table.hook('updating', changed);
  }
  window.addEventListener('online', () => requestSync());
  window.addEventListener('offline', () => userId && setState({ status: 'offline' }));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') requestSync();
  });
}

// ---------- Entrar y salir ----------

export async function sendCode(email: string): Promise<void> {
  if (!client) throw new Error('La nube no está configurada.');
  const { error } = await client.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
  if (error) throw new Error(friendlyError(error));
}

export async function verifyCode(email: string, code: string): Promise<void> {
  if (!client) throw new Error('La nube no está configurada.');
  const { error } = await client.auth.verifyOtp({ email: email.trim(), token: code.replace(/\D/g, ''), type: 'email' });
  if (error) throw new Error(friendlyError(error));
}

/** Sale de la cuenta en este celular. Los datos quedan guardados en el celular. */
export async function signOut(): Promise<void> {
  await client?.auth.signOut({ scope: 'local' });
}
