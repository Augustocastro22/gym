// Conexión con Supabase: entrar con email y contraseña (o Google) y sincronizar sola.
// La app nunca espera a la nube: todo se guarda primero en el celular.

import { useSyncExternalStore } from 'react';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { appUrl } from '../router';
import { SUPABASE_KEY, SUPABASE_URL } from './cloudConfig';
import { SYNCED_KINDS, getMeta, setMeta, syncedTable, type Kind } from './db';
import { downloadPhoto, syncPhotos, type PhotoRemote } from './photoSync';
import { applyingRemote, claimPhone, syncOnce, type PulledRow, type Remote } from './sync';

export type CloudStatus = 'off' | 'loading' | 'signed-out' | 'syncing' | 'synced' | 'offline' | 'error';

export interface CloudState {
  status: CloudStatus;
  email?: string;
  error?: string;
  /** Primera vez de esta cuenta en este celular: se espera a que baje lo que ya tenía. */
  firstSync?: boolean;
  /** false si Google está desactivado en Supabase: ahí no se muestra el botón. */
  google?: boolean;
}

// ---------- Estado, para mostrarlo en pantalla ----------

let state: CloudState = { status: SUPABASE_URL && SUPABASE_KEY ? 'loading' : 'off' };
const listeners = new Set<() => void>();

function setState(next: Partial<CloudState>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

export const cloudState = (): CloudState => state;

export function useCloud(): CloudState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    cloudState,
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

/** Las fotos van en Storage, en una carpeta por usuario (ver supabase/schema.sql). */
const PHOTO_BUCKET = 'exercise-photos';

function photoRemote(user: string): PhotoRemote {
  const bucket = client!.storage.from(PHOTO_BUCKET);
  const path = (id: string) => `${user}/${id}.jpg`;
  return {
    async upload(id, bytes, type) {
      const { error } = await bucket.upload(path(id), bytes, { contentType: type });
      if (error && !/already exists/i.test(error.message)) throw error;
    },
    async download(id) {
      const { data, error } = await bucket.download(path(id));
      return error ? null : { bytes: await data.arrayBuffer(), type: data.type || 'image/jpeg' };
    },
    async remove(id) {
      const { error } = await bucket.remove([path(id)]);
      if (error) throw error;
    },
  };
}

/** Baja la foto de un ejercicio que se agregó en otro celular. */
export async function fetchPhoto(id: string): Promise<boolean> {
  return client && userId ? downloadPhoto(photoRemote(userId), id) : false;
}

const offlineError = (msg: string) => /fetch|network|load failed/i.test(msg) || !navigator.onLine;

function syncError(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? String(e);
  if (offlineError(msg)) return 'No se pudo conectar con la nube. Revisá tu conexión a internet.';
  if (/push_records|does not exist|schema cache/i.test(msg)) return 'Faltan las tablas en Supabase (supabase/schema.sql).';
  return `No se pudo sincronizar: ${msg}`;
}

export function authError(e: unknown): string {
  const { message: msg = String(e), code = '', status } = (e ?? {}) as { message?: string; code?: string; status?: number };
  if (offlineError(msg)) return 'No se pudo conectar con la nube. Revisá tu conexión a internet.';
  if (code === 'invalid_credentials' || /invalid login/i.test(msg)) return 'El email o la contraseña no son correctos.';
  if (code === 'email_not_confirmed') return 'Falta confirmar tu email: tocá el link que te mandamos y volvé a entrar.';
  if (code === 'user_already_exists') return 'Ya hay una cuenta con ese email. Entrá con tu contraseña.';
  if (code === 'weak_password') return 'Esa contraseña es muy débil. Probá con una más larga.';
  if (code === 'signup_disabled') return 'No se pueden crear cuentas nuevas en esta app.';
  if (code === 'email_address_not_authorized') return 'Por ahora no se puede crear una cuenta con ese email. Probá entrando con Google.';
  if (status === 429) return 'Hubo muchos intentos seguidos. Esperá unos minutos y probá de nuevo.';
  return `No se pudo entrar: ${msg}`;
}

// ---------- Sincronización automática ----------

let timer: number | undefined;
let running: Promise<void> | null = null;
let again = false;

/** Pide una sincronización. Si llegan varios cambios seguidos, se juntan en una sola. */
export function requestSync(delayMs = 0): void {
  if (!client || !userId) return;
  window.clearTimeout(timer);
  timer = window.setTimeout(runSync, delayMs);
}

function runSync(): Promise<void> {
  if (!client || !userId) return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  if (!navigator.onLine) {
    setState({ status: 'offline' });
    return Promise.resolve();
  }
  running = syncAs(userId).finally(() => {
    running = null;
    if (again) {
      again = false;
      requestSync(1000);
    }
  });
  return running;
}

async function syncAs(id: string): Promise<void> {
  setState({ status: 'syncing', error: undefined });
  try {
    await syncOnce(remote, id);
    // Una foto que no sube no es un error de la sincronización: queda para la próxima.
    await syncPhotos(photoRemote(id));
    await setMeta('sync:lastSyncAt', new Date().toISOString());
    if (userId === id) setState({ status: 'synced' });
  } catch (e) {
    if (userId === id) setState({ status: navigator.onLine ? 'error' : 'offline', error: syncError(e) });
  }
}

// ---------- Rutinas compartidas ----------

const SHARE_MAX_MS = 5_000;

/** Guarda una rutina para compartirla y devuelve su código, o null si ahora no se puede (sin conexión, por ejemplo). */
export async function uploadShare(data: string): Promise<string | null> {
  if (!client || !userId || !navigator.onLine) return null;
  const upload = client.rpc('share_link', { p_data: data }).then(
    ({ data: id, error }) => (!error && typeof id === 'string' ? id : null),
    () => null,
  );
  const wait = new Promise<null>((done) => window.setTimeout(() => done(null), SHARE_MAX_MS));
  return Promise.race([upload, wait]);
}

/** La rutina de un código, o null si no existe. Tira un error si no se pudo preguntar. */
export async function downloadShare(id: string): Promise<string | null> {
  if (!client) throw new Error('La nube no está configurada.');
  const { data, error } = await client.rpc('open_link', { p_code: id });
  if (error) throw error;
  return typeof data === 'string' ? data : null;
}

// ---------- Quién está usando la app ----------

const AUTH_KEY = 'gym-auth';
const FIRST_SYNC_MAX_MS = 10_000;

interface User {
  id: string;
  email?: string;
}

/** La cuenta abierta en este celular, aunque no haya internet para renovar la sesión. */
function storedUser(): User | null {
  try {
    const user = JSON.parse(localStorage.getItem(AUTH_KEY) ?? 'null')?.user;
    return typeof user?.id === 'string' ? user : null;
  } catch {
    return null;
  }
}

/**
 * Al abrir la app casi siempre hay que renovar la sesión (dura una hora). Supabase la borra ante casi
 * cualquier error que no sea un corte de internet: demasiados pedidos, proyecto pausado, un Wi-Fi que
 * bloquea. Eso es pasajero, así que se hace pasar por falta de conexión y la cuenta queda abierta.
 * Solo se cierra si Supabase contesta que esa sesión ya no sirve.
 */
const cloudFetch: typeof fetch = async (input, init) => {
  const res = await fetch(input, init);
  const url = input instanceof Request ? input.url : String(input);
  if (res.ok || !url.includes('grant_type=refresh_token')) return res;
  const body = await res.clone().json().catch(() => null);
  const rejected = [400, 401, 403, 404, 422].includes(res.status) && Boolean(body?.error_code ?? body?.code);
  if (!rejected) throw new TypeError(`Failed to fetch (${res.status})`);
  return res;
};

async function enter(user: User): Promise<void> {
  if (userId === user.id) {
    setState({ email: user.email });
    if (state.status === 'offline' || state.status === 'error') requestSync();
    return;
  }
  userId = user.id;
  await claimPhone(user.id);
  const lastSync = await getMeta('sync:lastSyncAt');
  if (userId !== user.id) return; // salió mientras tanto
  setState({ email: user.email, status: 'syncing', firstSync: !lastSync });
  const wait = new Promise((done) => window.setTimeout(done, FIRST_SYNC_MAX_MS));
  await Promise.race([runSync(), wait]);
  setState({ firstSync: false });
}

function leave() {
  userId = null;
  window.clearTimeout(timer);
  setState({ status: 'signed-out', email: undefined, error: undefined, firstSync: false });
}

/** Se llama una vez al abrir la app. */
export function initCloud(): void {
  if (!SUPABASE_URL || !SUPABASE_KEY || client) return;
  client = createClient(SUPABASE_URL, SUPABASE_KEY, {
    // PKCE: al volver de Google los datos llegan en ?code=…, sin pisar la navegación por hash.
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storageKey: AUTH_KEY },
    global: { fetch: cloudFetch },
  });
  void fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY } })
    .then((r) => r.json())
    .then((r: { external?: { google?: boolean } }) => setState({ google: r.external?.google === true }))
    .catch(() => {}); // sin conexión: se muestran las dos formas de entrar
  const known = storedUser();
  if (known) void enter(known);
  client.auth.onAuthStateChange((_event, session) => {
    if (session) void enter(session.user);
    // Sin internet Supabase no puede renovar la sesión y avisa que no hay ninguna, pero la cuenta
    // sigue guardada: se sigue usando la app. Solo se sale cuando la sesión se borró de verdad.
    else if (!storedUser()) leave();
  });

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

export async function signIn(email: string, password: string): Promise<void> {
  if (!client) throw new Error('La nube no está configurada.');
  const { error } = await client.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw new Error(authError(error));
}

/**
 * Crea la cuenta. Devuelve true si falta confirmar el email antes de entrar.
 * La dirección a la que vuelve (appUrl) tiene que estar permitida en Supabase, igual que con Google.
 */
export async function signUp(email: string, password: string): Promise<boolean> {
  if (!client) throw new Error('La nube no está configurada.');
  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
    options: { emailRedirectTo: `${appUrl()}?confirmado=1` },
  });
  if (error) throw new Error(authError(error));
  // Si el email ya tenía cuenta, Supabase no da error pero devuelve el usuario sin identidades.
  if (data.user?.identities?.length === 0) throw new Error(authError({ code: 'user_already_exists' }));
  return !data.session;
}

export async function signInWithGoogle(): Promise<void> {
  if (!client) throw new Error('La nube no está configurada.');
  const { error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: appUrl() } });
  if (error) throw new Error(authError(error));
}

/** Sube lo que falte. Devuelve true si quedó todo en la nube. */
export async function flush(): Promise<boolean> {
  await running;
  await runSync();
  return state.status === 'synced';
}

/** Sale de la cuenta en este celular. */
export async function signOut(): Promise<void> {
  await client?.auth.signOut({ scope: 'local' });
}
