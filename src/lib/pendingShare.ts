// Rutina que se abrió desde un enlace antes de entrar a la cuenta. Al volver de Google la dirección
// pierde el hash, así que el enlace espera acá. No va en la base: ahí los datos ya son de una cuenta.

const KEY = 'gym-shared-routine';
const MAX_AGE_MS = 24 * 60 * 60_000; // para que no aparezca de la nada semanas después

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function savePendingShare(code: string, store: Store = localStorage): void {
  try {
    store.setItem(KEY, JSON.stringify({ code, at: Date.now() }));
  } catch {
    // sin lugar o en modo privado: igual queda en la dirección si se entra con contraseña
  }
}

export function peekPendingShare(store: Store = localStorage): string | null {
  try {
    const { code, at } = JSON.parse(store.getItem(KEY) ?? 'null') ?? {};
    return typeof code === 'string' && typeof at === 'number' && Date.now() - at < MAX_AGE_MS ? code : null;
  } catch {
    return null;
  }
}

/** La devuelve una sola vez. */
export function takePendingShare(store: Store = localStorage): string | null {
  const code = peekPendingShare(store);
  try {
    store.removeItem(KEY);
  } catch {
    // nada que hacer
  }
  return code;
}
