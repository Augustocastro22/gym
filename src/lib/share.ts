// Compartir el enlace de una rutina (uno o varios días) con el menú del celular, o copiarlo.

import { downloadShare, uploadShare } from '../data/cloud';
import { routineToShare } from '../data/db';
import { daysLabel } from '../data/plans';
import { appUrl, sharedPath } from '../router';
import { BROKEN, ShareLinkError, cloudCode, cloudId, decodeDays, encodeDays, type SharedRoutine } from './shareLink';

export type ShareResult = 'shared' | 'copied' | 'cancelled';

export interface ShareMessage {
  title: string;
  text: string; // el mensaje entero, con el enlace al final
  url: string;
}

/** Lo que recibe la otra persona. Va todo en un solo texto: hay apps que, si el enlace va aparte, tiran el mensaje. */
export function shareMessage(days: Pick<SharedRoutine, 'name' | 'items'>[], url: string): ShareMessage {
  const count = (n: number) => `${n} ${n === 1 ? 'ejercicio' : 'ejercicios'}`;
  const [title, intro] =
    days.length === 1
      ? [days[0].name, `Te paso mi rutina «${days[0].name}» (${count(days[0].items.length)}).`]
      : [
          `Rutina de ${daysLabel(days.length)}`,
          [`Te paso mi rutina de ${daysLabel(days.length)}:`, ...days.map((d) => `• ${d.name} (${count(d.items.length)})`)].join('\n'),
        ];
  return { title, url, text: `${intro}\n\nTocá el enlace para verla y guardarla en la app:\n${url}` };
}

/** El enlace corto si la rutina se pudo subir; si no, uno largo que la lleva adentro y anda igual. */
async function linkCode(days: SharedRoutine[]): Promise<string> {
  const data = await encodeDays(days);
  const id = await uploadShare(data);
  return id ? cloudCode(id) : data;
}

/** Los días de la rutina de un enlace, corto o largo. */
export async function openShared(code: string): Promise<SharedRoutine[]> {
  const id = cloudId(code);
  if (!id) return decodeDays(code);
  let data: string | null;
  try {
    data = await downloadShare(id);
  } catch (e) {
    console.error(e);
    throw new ShareLinkError('No se pudo traer la rutina. Revisá tu conexión a internet y probá de nuevo.');
  }
  if (!data) throw new ShareLinkError(BROKEN);
  return decodeDays(data);
}

/** El enlace sale de la dirección en la que se está usando la app, así anda igual en Vercel y en GitHub Pages. */
export async function routineLink(dayIds: string[]): Promise<ShareMessage> {
  const days = (await Promise.all(dayIds.map(routineToShare))).filter((d) => d !== undefined);
  if (days.length === 0) throw new Error('No se encontró la rutina.');
  const empty = days.find((d) => d.items.length === 0);
  if (empty) throw new Error(`«${empty.name}» no tiene ejercicios para compartir.`);
  return shareMessage(days, `${appUrl()}#${sharedPath(await linkCode(days))}`);
}

export const canShare = () => typeof navigator.share === 'function';

/** Abre el menú del celular. Se llama directo al tocar, con el mensaje ya armado: si no, el iPhone no lo permite. */
export async function sendMessage(m: ShareMessage): Promise<ShareResult> {
  try {
    await navigator.share({ title: m.title, text: m.text });
    return 'shared';
  } catch (e) {
    if ((e as Error).name === 'AbortError') return 'cancelled'; // cerró el menú
    return copyMessage(m); // el menú no anduvo
  }
}

/** Copia el mensaje con el enlace. */
export async function copyMessage(m: ShareMessage): Promise<ShareResult> {
  try {
    await navigator.clipboard.writeText(m.text);
    return 'copied';
  } catch {
    // El navegador no deja copiar solo: se muestra el enlace para copiarlo a mano.
    window.prompt('Copiá este enlace y mandáselo:', m.url);
    return 'cancelled';
  }
}
