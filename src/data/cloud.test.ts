// La sesión tiene que seguir abierta cada vez que se abre la app: se entra una sola vez por celular.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./cloudConfig', () => ({ SUPABASE_URL: 'https://nube.test', SUPABASE_KEY: 'clave' }));

const AUTH_KEY = 'gym-auth';
const HOUR = 3600;
const user = { id: 'user-1', email: 'yo@example.com', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' };

const { setImmediate: nextTurn } = globalThis as unknown as { setImmediate: (done: (v: unknown) => void) => void };
const now = () => Math.floor(Date.now() / 1000);
const b64 = (o: unknown) => btoa(JSON.stringify(o)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
const session = (refresh: string, expiresIn: number) => ({
  access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, exp: now() + expiresIn })}.firma`,
  refresh_token: refresh,
  token_type: 'bearer',
  expires_in: expiresIn,
  expires_at: now() + expiresIn,
  user,
});
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let stored: Map<string, string>;
/** Qué contesta la nube cuando la app quiere renovar la sesión. */
let onRefresh: (token: string) => Response;
let refreshes: string[];

const savedToken = () => JSON.parse(stored.get(AUTH_KEY) ?? 'null')?.refresh_token;

/** Abre la app de cero, como al tocar el ícono, y deja pasar un rato. */
async function openApp(seconds = 90) {
  vi.resetModules();
  const cloud = await import('./cloud');
  cloud.initCloud();
  for (let i = 0; i < seconds; i++) {
    await vi.advanceTimersByTimeAsync(1000);
    // La base local corre en tiempo real: se le da lugar para terminar.
    for (let n = 0; n < 20; n++) await new Promise(nextTurn);
  }
  return cloud.cloudState();
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  stored = new Map();
  refreshes = [];
  onRefresh = () => json(500, {});
  const target = () => ({ addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => stored.get(k) ?? null,
    setItem: (k: string, v: string) => void stored.set(k, v),
    removeItem: (k: string) => void stored.delete(k),
  });
  vi.stubGlobal('window', {
    ...target(),
    location: { href: 'https://app.test/', origin: 'https://app.test' },
    setTimeout: (...a: Parameters<typeof setTimeout>) => setTimeout(...a),
    clearTimeout: (t: number) => clearTimeout(t),
  });
  vi.stubGlobal('document', { ...target(), visibilityState: 'visible' });
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('BroadcastChannel', undefined);
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url.includes('grant_type=refresh_token')) {
      const token = JSON.parse(String(init?.body)).refresh_token as string;
      refreshes.push(token);
      return onRefresh(token);
    }
    if (url.includes('/settings')) return json(200, { external: { google: true } });
    return json(200, []);
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('la cuenta queda abierta', () => {
  it('pide usuario solo si nunca se entró', async () => {
    expect((await openApp()).status).toBe('signed-out');
  });

  it('abre directo con la sesión vigente', async () => {
    stored.set(AUTH_KEY, JSON.stringify(session('r1', HOUR)));
    expect(await openApp()).toMatchObject({ status: 'synced', email: user.email });
    expect(refreshes).toEqual([]);
  });

  it('se renueva sola al abrir días después, una y otra vez', async () => {
    stored.set(AUTH_KEY, JSON.stringify(session('r1', -30 * 24 * HOUR)));
    onRefresh = (t) => json(200, session(`r${Number(t.slice(1)) + 1}`, HOUR));
    for (const next of ['r2', 'r3', 'r4']) {
      expect(await openApp()).toMatchObject({ status: 'synced', email: user.email });
      expect(savedToken()).toBe(next);
      vi.setSystemTime(Date.now() + 7 * 24 * HOUR * 1000);
    }
  });

  const passing: [string, () => Response][] = [
    ['no hay internet', () => { throw new TypeError('Failed to fetch'); }],
    ['la nube está caída', () => json(503, { message: 'unavailable' })],
    ['hay demasiados pedidos', () => json(429, { error_code: 'over_request_rate_limit', msg: 'too many' })],
    ['el proyecto está pausado', () => json(540, { message: 'project paused' })],
    ['el Wi-Fi contesta con su propia página', () => new Response('<html>Entrá al Wi-Fi</html>', { status: 200 })],
    ['el Wi-Fi bloquea con su propia página', () => new Response('<html>Bloqueado</html>', { status: 403 })],
  ];
  it.each(passing)('sigue abierta si %s', async (_name, answer) => {
    stored.set(AUTH_KEY, JSON.stringify(session('r1', -HOUR)));
    onRefresh = answer;
    expect((await openApp()).status).not.toBe('signed-out');
    expect(savedToken()).toBe('r1');

    // Cuando se arregla, se renueva sin pedir nada.
    onRefresh = () => json(200, session('r2', HOUR));
    expect((await openApp()).status).toBe('synced');
    expect(savedToken()).toBe('r2');
  });

  it('pide usuario si la nube dice que esa sesión ya no existe', async () => {
    stored.set(AUTH_KEY, JSON.stringify(session('r1', -HOUR)));
    onRefresh = () => json(400, { error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' });
    expect((await openApp()).status).toBe('signed-out');
  });
});
