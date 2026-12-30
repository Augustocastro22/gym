// Compartir el enlace de una rutina con el menú del celular o, si no hay, copiarlo.

import { routineToShare } from '../data/db';
import { appUrl, sharedPath } from '../router';
import { encodeRoutine } from './shareLink';

export type ShareResult = 'shared' | 'copied' | 'cancelled';

/** El enlace sale de la dirección en la que se está usando la app, así anda igual en Vercel y en GitHub Pages. */
export async function routineLink(id: string): Promise<{ name: string; url: string }> {
  const routine = await routineToShare(id);
  if (!routine) throw new Error('No se encontró la rutina.');
  return { name: routine.name, url: `${appUrl()}#${sharedPath(await encodeRoutine(routine))}` };
}

export async function shareRoutine(id: string): Promise<ShareResult> {
  const { name, url } = await routineLink(id);
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: name, text: `Te paso mi rutina «${name}»:`, url });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled'; // cerró el menú
      // Si el menú no anduvo, se copia.
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    // El navegador no deja copiar solo: se muestra para copiarlo a mano.
    window.prompt('Copiá este enlace y mandáselo:', url);
    return 'cancelled';
  }
}
