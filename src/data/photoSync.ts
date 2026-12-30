// Subir y bajar las fotos propias, sin depender de Supabase (se prueba con una nube de mentira).
// Van aparte de los demás registros: pesan mucho más, y si algo falla con una foto los entrenamientos
// se tienen que seguir subiendo igual. Cada foto tiene su id y no cambia: cambiarla es otra foto.
// Se bajan recién al verlas, y quedan en el celular.

import { db } from './db';

export interface PhotoRemote {
  /** Si ya estaba subida (se cortó antes de enterarse), no es un error. */
  upload(id: string, bytes: ArrayBuffer, type: string): Promise<void>;
  /** null si no está en la nube. */
  download(id: string): Promise<{ bytes: ArrayBuffer; type: string } | null>;
  remove(id: string): Promise<void>;
}

/** Sube las fotos nuevas y borra las que se sacaron. Devuelve cuántas quedaron para la próxima. */
export async function syncPhotos(remote: PhotoRemote): Promise<number> {
  let failed = 0;
  for (const photo of await db.photos.where('pending').anyOf('subir', 'borrar').toArray()) {
    try {
      if (photo.pending === 'borrar') {
        await remote.remove(photo.id);
        await db.photos.delete(photo.id);
      } else if (photo.bytes) {
        await remote.upload(photo.id, photo.bytes, photo.type);
        await db.transaction('rw', db.photos, async () => {
          // Si se sacó mientras subía, hay que borrarla de la nube en la próxima.
          const now = await db.photos.get(photo.id);
          await db.photos.put(now ? { ...now, pending: now.pending === 'subir' ? '' : now.pending } : { id: photo.id, type: photo.type, pending: 'borrar' });
        });
      }
    } catch (e) {
      console.warn('No se pudo sincronizar una foto', e);
      failed++;
    }
  }
  return failed;
}

/** Trae una foto que se agregó en otro celular. Devuelve false si todavía no está en la nube. */
export async function downloadPhoto(remote: PhotoRemote, id: string): Promise<boolean> {
  const found = await remote.download(id);
  if (!found) return false;
  await db.transaction('rw', db.photos, async () => {
    if (!(await db.photos.get(id))) await db.photos.add({ id, ...found, pending: '' });
  });
  return true;
}
