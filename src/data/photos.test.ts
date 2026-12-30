// Fotos propias: guardar en el celular, subir, bajar en otro y borrar.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { SYNCED_KINDS, createExercise, db, getExercise, getPhoto, setPhoto, syncedTable } from './db';
import { downloadPhoto, syncPhotos, type PhotoRemote } from './photoSync';
import { claimPhone } from './sync';
import { fitSize } from '../lib/photo';

class FakeStorage implements PhotoRemote {
  files = new Map<string, { bytes: ArrayBuffer; type: string }>();
  down = false;
  uploads = 0;
  onUpload?: () => Promise<void>;
  async upload(id: string, bytes: ArrayBuffer, type: string) {
    if (this.down) throw new Error('Bucket not found');
    this.uploads++;
    this.files.set(id, { bytes, type });
    await this.onUpload?.();
  }
  async download(id: string) {
    return this.files.get(id) ?? null;
  }
  async remove(id: string) {
    if (this.down) throw new Error('Bucket not found');
    this.files.delete(id);
  }
}

const photo = (n: number) => ({ bytes: new Uint8Array([n, n, n]).buffer, type: 'image/jpeg' });
const photoIdOf = async (id: string) => (await getExercise(id))?.photoId;

beforeEach(async () => {
  await Promise.all([...SYNCED_KINDS.map((k) => syncedTable(k).clear()), db.photos.clear(), db.meta.clear()]);
});

describe('fotos de los ejercicios', () => {
  it('se guarda en el celular y se sube una sola vez', async () => {
    const cloud = new FakeStorage();
    const e = await createExercise('Mío', 'pecho');
    await setPhoto(e.id, photo(1));
    const id = (await photoIdOf(e.id))!;
    expect(new Uint8Array((await getPhoto(id))!.bytes!)).toEqual(new Uint8Array([1, 1, 1]));
    expect(await syncPhotos(cloud)).toBe(0);
    await syncPhotos(cloud);
    expect(cloud.uploads).toBe(1);
    expect((await getPhoto(id))?.pending).toBe('');
  });

  it('si la nube falla, la foto sigue en el celular y sube después', async () => {
    const cloud = new FakeStorage();
    cloud.down = true;
    const e = await createExercise('Mío', 'pecho');
    await setPhoto(e.id, photo(1));
    expect(await syncPhotos(cloud)).toBe(1);
    expect((await getPhoto((await photoIdOf(e.id))!))?.bytes).toBeDefined();
    cloud.down = false;
    expect(await syncPhotos(cloud)).toBe(0);
    expect(cloud.files.size).toBe(1);
  });

  it('al cambiarla o sacarla, la anterior se borra de la nube', async () => {
    const cloud = new FakeStorage();
    const e = await createExercise('Mío', 'pecho');
    await setPhoto(e.id, photo(1));
    await syncPhotos(cloud);
    await setPhoto(e.id, photo(2));
    await syncPhotos(cloud);
    expect([...cloud.files.keys()]).toEqual([await photoIdOf(e.id)]);
    await setPhoto(e.id, null);
    await syncPhotos(cloud);
    expect(cloud.files.size).toBe(0);
    expect(await db.photos.count()).toBe(0);
    expect(await photoIdOf(e.id)).toBeUndefined();
  });

  it('una que nunca subió se saca sin dejar nada pendiente', async () => {
    const e = await createExercise('Mío', 'pecho');
    await setPhoto(e.id, photo(1));
    await setPhoto(e.id, null);
    expect(await db.photos.count()).toBe(0);
  });

  it('si se saca justo mientras sube, no queda en la nube', async () => {
    const cloud = new FakeStorage();
    const e = await createExercise('Mío', 'pecho');
    await setPhoto(e.id, photo(1));
    cloud.onUpload = () => setPhoto(e.id, null);
    await syncPhotos(cloud);
    await syncPhotos(cloud);
    expect(cloud.files.size).toBe(0);
    expect(await db.photos.count()).toBe(0);
  });

  it('en otro celular se baja al mirarla y queda guardada', async () => {
    const cloud = new FakeStorage();
    cloud.files.set('p1', photo(7));
    expect(await downloadPhoto(cloud, 'no-esta')).toBe(false);
    expect(await downloadPhoto(cloud, 'p1')).toBe(true);
    expect(await getPhoto('p1')).toMatchObject({ pending: '' });
    await syncPhotos(cloud);
    expect(cloud.uploads).toBe(0);
  });

  it('si entra otra persona en el celular, no quedan las fotos de la anterior', async () => {
    await claimPhone('a');
    const e = await createExercise('Mío', 'pecho');
    await setPhoto(e.id, photo(1));
    await claimPhone('b');
    expect(await db.photos.count()).toBe(0);
  });

  it('achica sin deformar y sin agrandar', () => {
    expect(fitSize(4000, 3000)).toEqual({ width: 1000, height: 750 });
    expect(fitSize(3000, 4000)).toEqual({ width: 750, height: 1000 });
    expect(fitSize(600, 400)).toEqual({ width: 600, height: 400 });
  });
});
