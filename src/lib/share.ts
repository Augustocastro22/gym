// Compartir el enlace de una rutina (uno o varios días) con el menú del celular o, si no hay, copiarlo.

import { routineToShare } from '../data/db';
import { daysLabel } from '../data/plans';
import { appUrl, sharedPath } from '../router';
import { encodeDays } from './shareLink';

export type ShareResult = 'shared' | 'copied' | 'cancelled';

/** El enlace sale de la dirección en la que se está usando la app, así anda igual en Vercel y en GitHub Pages. */
export async function routineLink(dayIds: string[]): Promise<{ name: string; text: string; url: string }> {
  const days = (await Promise.all(dayIds.map(routineToShare))).filter((d) => d !== undefined);
  if (days.length === 0) throw new Error('No se encontró la rutina.');
  const empty = days.find((d) => d.items.length === 0);
  if (empty) throw new Error(`«${empty.name}» no tiene ejercicios para compartir.`);
  const [name, text] =
    days.length === 1
      ? [days[0].name, `Te paso mi rutina «${days[0].name}»:`]
      : [`Rutina de ${daysLabel(days.length)}`, `Te paso mi rutina de ${daysLabel(days.length)}:`];
  return { name, text, url: `${appUrl()}#${sharedPath(await encodeDays(days))}` };
}

export async function shareDays(dayIds: string[]): Promise<ShareResult> {
  const { name, text, url } = await routineLink(dayIds);
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: name, text, url });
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
