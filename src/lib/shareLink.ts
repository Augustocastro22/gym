// Enlace para pasarle una rutina a otra persona. La rutina viaja entera adentro del enlace, comprimida:
// no se sube a ningún lado y el que la recibe se queda con una copia propia.
//
// Lo que llega en un enlace es de afuera: decodeRoutine() revisa todo antes de devolverlo.

import type { Equipment } from '../data/equipment';
import type { MuscleGroup } from '../data/types';

export interface SharedItem {
  name: string;
  group: MuscleGroup;
  /** Falta si el enlace trae algo que esta versión no conoce. */
  equipment?: Equipment;
  /** Id del ejercicio original de la app, solo si quien comparte le cambió el nombre. */
  seed?: string;
  sets: number | null;
  reps: string;
}

export interface SharedRoutine {
  /** Identifica a la rutina entre las copias, para avisar si ya se guardó. */
  key: string;
  name: string;
  groups: MuscleGroup[];
  items: SharedItem[];
}

export class ShareLinkError extends Error {}

const TOO_LONG = 'La rutina es demasiado larga para compartirla.';
const BROKEN = 'El enlace está incompleto o roto. Pedile a quien te lo mandó que comparta la rutina de nuevo.';
const NEWER = 'Este enlace es de una versión más nueva de la app. Cerrá la app, volvé a abrirla y probá otra vez.';
const OLD_BROWSER = 'Este navegador es muy viejo para abrir el enlace. Actualizá el celular o probá con otro navegador.';

// Primera letra del enlace: cómo está guardado lo que sigue. Un formato nuevo lleva otra letra.
const COMPRESSED = 'c';
const PLAIN = 'p'; // si el celular no sabe comprimir

const MAX_CODE = 12_000; // caracteres del enlace
const MAX_BYTES = 40_000; // ya descomprimido
const MAX_ITEMS = 60;
const MAX_NAME = 100;
const MAX_REPS = 40;
const MAX_SETS = 99;

// Una letra fija para cada uno: no cambiarlas, hay enlaces dando vueltas.
const GROUP_CODE: Record<MuscleGroup, string> = {
  pecho: 'p',
  espalda: 'e',
  hombros: 'h',
  biceps: 'b',
  triceps: 't',
  piernas: 'i',
  abdominales: 'a',
  otro: 'o',
};
const EQUIPMENT_CODE: Record<Equipment, string> = { mancuernas: 'm', barra: 'b', ladrillos: 'l', discos: 'd' };

const byCode = <T extends string>(codes: Record<T, string>, code: unknown) =>
  (Object.keys(codes) as T[]).find((k) => codes[k] === code);

/** Sin saltos de línea ni caracteres de control, y con un largo máximo. */
const cleanText = (s: string, max: number) =>
  [...s.replace(/\p{Cc}/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, max).join('');

// ---------- Armar ----------

export async function encodeRoutine(r: SharedRoutine): Promise<string> {
  if (r.items.length === 0) throw new ShareLinkError('La rutina no tiene ejercicios para compartir.');
  if (r.items.length > MAX_ITEMS) throw new ShareLinkError(TOO_LONG);
  const data = [
    r.key,
    cleanText(r.name, MAX_NAME),
    r.groups.map((g) => GROUP_CODE[g]).join(''),
    r.items.map((i) => [
      cleanText(i.name, MAX_NAME),
      GROUP_CODE[i.group],
      i.equipment ? EQUIPMENT_CODE[i.equipment] : '',
      i.sets === null ? 0 : Math.min(i.sets, MAX_SETS),
      cleanText(i.reps, MAX_REPS),
      ...(i.seed ? [i.seed] : []),
    ]),
  ];
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  const code =
    typeof CompressionStream === 'undefined'
      ? PLAIN + toBase64Url(bytes)
      : COMPRESSED + toBase64Url(await through(bytes, new CompressionStream('deflate'), Infinity));
  if (code.length > MAX_CODE || bytes.length > MAX_BYTES) throw new ShareLinkError(TOO_LONG);
  return code;
}

// ---------- Leer ----------

/** Devuelve la rutina del enlace, ya revisada, o tira un ShareLinkError con un mensaje para mostrar. */
export async function decodeRoutine(code: string): Promise<SharedRoutine> {
  const format = code[0];
  if (code.length > MAX_CODE || !/^[A-Za-z0-9_-]{2,}$/.test(code)) throw new ShareLinkError(BROKEN);
  if (format !== COMPRESSED && format !== PLAIN) throw new ShareLinkError(NEWER);
  if (format === COMPRESSED && typeof DecompressionStream === 'undefined') throw new ShareLinkError(OLD_BROWSER);
  let data: unknown;
  try {
    let bytes = fromBase64Url(code.slice(1));
    // Si al enlace le falta un pedazo o le cambió una letra, acá falla (trae su propio control).
    if (format === COMPRESSED) bytes = await through(bytes, new DecompressionStream('deflate'), MAX_BYTES);
    data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new ShareLinkError(BROKEN);
  }
  const routine = readRoutine(data);
  if (!routine) throw new ShareLinkError(BROKEN);
  return routine;
}

function readRoutine(data: unknown): SharedRoutine | null {
  if (!Array.isArray(data)) return null;
  const [key, name, groups, list] = data as unknown[];
  if (typeof key !== 'string' || !/^[0-9a-f]{12}$/.test(key)) return null;
  if (typeof name !== 'string' || typeof groups !== 'string' || groups.length > 20) return null;
  if (!Array.isArray(list) || list.length === 0 || list.length > MAX_ITEMS) return null;
  const items = list.map(readItem);
  if (!items.every((i) => i !== null)) return null;
  return {
    key,
    name: cleanText(name, MAX_NAME) || 'Rutina',
    groups: [...new Set([...groups].map((c) => byCode(GROUP_CODE, c)).filter((g) => g !== undefined))],
    items,
  };
}

function readItem(data: unknown): SharedItem | null {
  if (!Array.isArray(data)) return null;
  const [rawName, group, equipment, sets, reps, seed] = data as unknown[];
  if (typeof rawName !== 'string' || typeof reps !== 'string') return null;
  const name = cleanText(rawName, MAX_NAME);
  if (!name) return null;
  if (typeof sets !== 'number' || !Number.isInteger(sets) || sets < 0 || sets > MAX_SETS) return null;
  if (seed !== undefined && (typeof seed !== 'string' || !/^seed-[a-z0-9-]{1,100}$/.test(seed))) return null;
  const known = byCode(EQUIPMENT_CODE, equipment);
  return {
    name,
    group: byCode(GROUP_CODE, group) ?? 'otro',
    ...(known ? { equipment: known } : {}),
    ...(seed ? { seed } : {}),
    sets: sets || null,
    reps: cleanText(reps, MAX_REPS),
  };
}

// ---------- Bytes ----------

/** Pasa los bytes por el compresor. Corta si sale más de `max`: un enlace chico puede inflarse muchísimo. */
async function through(
  bytes: Uint8Array<ArrayBuffer>,
  stream: CompressionStream | DecompressionStream,
  max: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      throw new Error('Demasiado grande');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  const binary = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
}
