// Enlace corto (la rutina en la nube) y el largo, que queda para cuando no se puede subir.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const nube = vi.hoisted(() => ({ upload: vi.fn(), download: vi.fn() }));
vi.mock('../data/cloud', () => ({ uploadShare: nube.upload, downloadShare: nube.download }));

import { createRoutine } from '../data/db';
import { openShared, routineLink } from './share';

const draft = { name: 'Piernas', groups: ['piernas' as const], items: [{ exerciseId: 'seed-prensa', sets: 4, reps: '10' }] };
const codeOf = (url: string) => url.split('/compartida/')[1];

beforeEach(() => {
  vi.stubGlobal('window', { location: { origin: 'https://app.test' } });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  nube.upload.mockReset();
  nube.download.mockReset();
});

describe('enlace de una rutina', () => {
  it('es corto si se pudo subir, y se abre con lo que se subió', async () => {
    const { ensureDefaults } = await import('../data/db');
    await ensureDefaults();
    const { id } = await createRoutine(draft);
    let saved = '';
    nube.upload.mockImplementation(async (data: string) => ((saved = data), 'aB3dE5gH7j'));
    const { url, text } = await routineLink([id]);
    expect(url).toBe('https://app.test/#/compartida/naB3dE5gH7j');
    expect(text.endsWith(url)).toBe(true);

    nube.download.mockImplementation(async (code: string) => (code === 'aB3dE5gH7j' ? saved : null));
    expect((await openShared(codeOf(url)))[0]).toMatchObject({ name: 'Piernas', items: [{ sets: 4, reps: '10' }] });
  });

  it('es largo si no se pudo subir, y se abre sin la nube', async () => {
    const { id } = await createRoutine(draft);
    nube.upload.mockResolvedValue(null);
    const { url } = await routineLink([id]);
    expect(codeOf(url)[0]).toBe('c');
    expect((await openShared(codeOf(url)))[0].name).toBe('Piernas');
    expect(nube.download).not.toHaveBeenCalled();
  });

  it('avisa si no existe, si está mal copiado o si no hay conexión', async () => {
    nube.download.mockResolvedValue(null);
    await expect(openShared('naB3dE5gH7j')).rejects.toThrow('incompleto o roto');
    await expect(openShared('naB3%')).rejects.toThrow('incompleto o roto');
    expect(nube.download).toHaveBeenCalledTimes(1);
    nube.download.mockRejectedValue(new TypeError('Failed to fetch'));
    await expect(openShared('naB3dE5gH7j')).rejects.toThrow('conexión');
    // Lo que baja se revisa igual que lo que viene en un enlace, y no puede apuntar a otro código.
    nube.download.mockResolvedValue('naB3dE5gH7j');
    await expect(openShared('naB3dE5gH7j')).rejects.toThrow();
  });
});
