import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseHash, sharedPath } from '../router';
import { peekPendingShare, savePendingShare, takePendingShare } from './pendingShare';
import { ShareLinkError, decodeDays, encodeDays, type SharedItem, type SharedRoutine } from './shareLink';

const encodeOne = (r: SharedRoutine) => encodeDays([r]);
const decodeOne = async (code: string) => {
  const days = await decodeDays(code);
  expect(days).toHaveLength(1);
  return days[0];
};

const item = (name: string, changes: Partial<SharedItem> = {}): SharedItem => ({
  name,
  group: 'pecho',
  equipment: 'barra',
  sets: 4,
  reps: '10',
  ...changes,
});

const routine: SharedRoutine = {
  key: 'a1b2c3d4e5f6',
  name: 'Día 1: pecho, hombros y tríceps 💪',
  groups: ['pecho', 'hombros', 'triceps'],
  items: [
    item('Press banca con barra', { reps: '12-10-8-6' }),
    item('Press inclinado con mancuernas', { equipment: 'mancuernas' }),
    item('Aperturas con mancuernas', { equipment: 'mancuernas', sets: 3, reps: '12' }),
    item('Cruce de poleas', { equipment: 'ladrillos', sets: 3, reps: '15' }),
    item('Press militar con barra', { group: 'hombros' }),
    item('Vuelos laterales', { group: 'hombros', equipment: 'mancuernas', reps: '8 a 10' }),
    item('Pájaros sentado', { group: 'hombros', equipment: 'mancuernas', seed: 'seed-pajaros' }),
    item('Tríceps en polea con soga', { group: 'triceps', equipment: 'ladrillos', reps: '12-10-8-6' }),
    item('Press francés', { group: 'triceps', sets: null, reps: '' }),
    item('Patada de tríceps', { group: 'triceps', equipment: 'mancuernas', sets: 3, reps: '' }),
    item('Extensión sobre la cabeza', { group: 'triceps', equipment: 'ladrillos' }),
    item('Prensa', { group: 'piernas', equipment: 'discos' }),
    item('Cadera 90/90', { group: 'movilidad', equipment: 'sinpeso', sets: 2 }),
  ],
};

/** Un enlace bien comprimido con cualquier cosa adentro. */
async function forge(data: unknown): Promise<string> {
  const text = typeof data === 'string' ? data : JSON.stringify(data);
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  const binary = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
  return `c${btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}
const okItem = ['Press', 'p', 'b', 4, '10'];
const forged = (changes: Partial<Record<0 | 1 | 2 | 3, unknown>>) =>
  forge(Object.assign(['a1b2c3d4e5f6', 'Día 1', 'p', [okItem]], changes));

afterEach(() => vi.unstubAllGlobals());

describe('enlace de una rutina', () => {
  it('va y vuelve igual', async () => {
    expect(await decodeOne(await encodeOne(routine))).toEqual(routine);
  });

  it('con 12 ejercicios entra cómodo en un mensaje y no necesita escapes', async () => {
    const code = await encodeOne(routine);
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(code.length).toBeLessThan(600);
  });

  it('pasa por la dirección sin cambiar', async () => {
    const code = await encodeOne(routine);
    expect(parseHash(`#${sharedPath(code)}`)).toEqual({ name: 'shared', code });
  });

  it('anda en un celular que no sabe comprimir', async () => {
    vi.stubGlobal('CompressionStream', undefined);
    const code = await encodeOne(routine);
    vi.unstubAllGlobals();
    expect(code[0]).toBe('p');
    expect(await decodeOne(code)).toEqual(routine);
  });

  it('avisa si el navegador no sabe descomprimir', async () => {
    const code = await encodeOne(routine);
    vi.stubGlobal('DecompressionStream', undefined);
    await expect(decodeOne(code)).rejects.toThrow(/muy viejo/);
  });

  it('no arma enlaces vacíos ni que después no se puedan abrir', async () => {
    await expect(encodeOne({ ...routine, items: [] })).rejects.toThrow(/no tiene ejercicios/);
    await expect(encodeOne({ ...routine, items: Array(61).fill(item('Press')) })).rejects.toThrow(/demasiado larga/);
    const long = await encodeOne({
      ...routine,
      name: 'x'.repeat(500),
      items: [item('y'.repeat(500), { sets: 5000, reps: '9-'.repeat(200) })],
    });
    const back = await decodeOne(long);
    expect(back.name).toHaveLength(100);
    expect(back.items[0].name).toHaveLength(100);
    expect(back.items[0].sets).toBe(99);
  });
});

describe('enlace con varios días', () => {
  const days = [1, 2, 3, 4].map((n) => ({ ...routine, key: `a1b2c3d4e5f${n}`, name: `Día ${n}` }));

  it('va y vuelve igual, con o sin compresión, y entra en un mensaje', async () => {
    const code = await encodeDays(days);
    expect(await decodeDays(code)).toEqual(days);
    expect(code.length).toBeLessThan(1500);
    vi.stubGlobal('CompressionStream', undefined);
    expect(await decodeDays(await encodeDays(days))).toEqual(days);
  });

  it('con un solo día sale el enlace de siempre, que las versiones viejas abren', async () => {
    expect((await encodeDays([routine]))[0]).toBe('c');
    expect((await encodeDays(days))[0]).toBe('d');
    expect(await decodeDays(await forged({}))).toMatchObject([{ name: 'Día 1' }]);
  });

  it('rechaza uno sin días, con demasiados o con un día roto', async () => {
    const day = ['a1b2c3d4e5f6', 'Día 1', 'p', [okItem]];
    const several = async (data: unknown) => 'd' + (await forge(data)).slice(1);
    expect(await decodeDays(await several([day, day]))).toHaveLength(2);
    for (const bad of [[], Array(15).fill(day), [day, ['x']], day, {}, null]) {
      await expect(decodeDays(await several(bad)), JSON.stringify(bad)).rejects.toThrow(ShareLinkError);
    }
    await expect(encodeDays([])).rejects.toThrow(ShareLinkError);
    await expect(encodeDays([routine, { ...routine, items: [] }])).rejects.toThrow(ShareLinkError);
    await expect(encodeDays(Array(15).fill(routine))).rejects.toThrow(ShareLinkError);
  });
});

describe('enlaces rotos', () => {
  const broken = (code: string) => expect(decodeOne(code)).rejects.toThrow(/incompleto o roto/);

  it('cortado en cualquier lugar, con o sin compresión', async () => {
    const compressed = await encodeOne(routine);
    vi.stubGlobal('CompressionStream', undefined);
    const plain = await encodeOne(routine);
    vi.unstubAllGlobals();
    for (const code of [compressed, plain]) {
      for (let n = 0; n < code.length - 1; n += 7) {
        await expect(decodeOne(code.slice(0, n))).rejects.toBeInstanceOf(ShareLinkError);
      }
    }
  });

  it('con una letra cambiada', async () => {
    const code = await encodeOne(routine);
    const at = Math.floor(code.length / 2);
    await broken(code.slice(0, at) + (code[at] === 'A' ? 'B' : 'A') + code.slice(at + 1));
  });

  it('vacío, con otros caracteres o larguísimo', async () => {
    await broken('');
    await broken('c');
    await broken('c%E0%A4%A');
    await broken('hola que tal');
    await broken(`c${'A'.repeat(20_000)}`);
  });

  it('de un formato que todavía no existe', async () => {
    await expect(decodeOne('zAAAA')).rejects.toThrow(/versión más nueva/);
  });

  it('uno chico que se infla muchísimo', async () => {
    const bomb = await forge(' '.repeat(5_000_000));
    expect(bomb.length).toBeLessThan(12_000);
    await broken(bomb);
  });

  it('con contenido que no es una rutina', async () => {
    for (const data of ['no es json', null, 7, {}, []]) await broken(await forge(data));
    await broken(await forged({ 0: '<script>' }));
    await broken(await forged({ 1: 5 }));
    await broken(await forged({ 2: null }));
    await broken(await forged({ 3: [] }));
    await broken(await forged({ 3: Array(61).fill(okItem) }));
    await broken(await forged({ 3: [okItem, null] }));
    await broken(await forged({ 3: [['  ', 'p', 'b', 4, '10']] }));
    await broken(await forged({ 3: [['Press', 'p', 'b', -1, '10']] }));
    await broken(await forged({ 3: [['Press', 'p', 'b', 1e9, '10']] }));
    await broken(await forged({ 3: [['Press', 'p', 'b', '4', '10']] }));
    await broken(await forged({ 3: [['Press', 'p', 'b', 4, 10]] }));
    await broken(await forged({ 3: [['Press', 'p', 'b', 4, '10', 'otro-id']] }));
  });

  it('limpia los textos y tolera un músculo o un equipo que no conoce', async () => {
    const r = await decodeOne(await forged({ 1: ' Día\n\u0000 1 ', 2: 'p?p', 3: [[' Press \n banca ', '?', '?', 0, '10']] }));
    expect(r.name).toBe('Día 1');
    expect(r.groups).toEqual(['pecho']);
    expect(r.items).toEqual([{ name: 'Press banca', group: 'otro', sets: null, reps: '10' }]);
  });

  it('un % suelto en la dirección no rompe la app', () => {
    expect(parseHash('#/compartida/c%E0%A4%A')).toEqual({ name: 'shared', code: 'c%E0%A4%A' });
    expect(parseHash('#/compartida')).toEqual({ name: 'shared', code: '' });
  });
});

describe('rutina que espera a que se entre a la cuenta', () => {
  const fakeStore = () => {
    const m = new Map<string, string>();
    return {
      getItem: (k: string) => m.get(k) ?? null,
      setItem: (k: string, v: string) => void m.set(k, v),
      removeItem: (k: string) => void m.delete(k),
    };
  };
  afterEach(() => vi.useRealTimers());

  it('se devuelve una sola vez', () => {
    const store = fakeStore();
    savePendingShare('cABC', store);
    expect(peekPendingShare(store)).toBe('cABC');
    expect(takePendingShare(store)).toBe('cABC');
    expect(takePendingShare(store)).toBeNull();
  });

  it('se olvida al día siguiente y aguanta basura', () => {
    const store = fakeStore();
    vi.useFakeTimers();
    savePendingShare('cABC', store);
    vi.advanceTimersByTime(25 * 60 * 60_000);
    expect(peekPendingShare(store)).toBeNull();
    store.setItem('gym-shared-routine', '{roto');
    expect(takePendingShare(store)).toBeNull();
    store.setItem('gym-shared-routine', '{"code":5}');
    expect(takePendingShare(store)).toBeNull();
  });
});
