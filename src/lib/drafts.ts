// Lo que se escribió en series que todavía no se tildaron, para no perderlo si se cambia de pantalla
// o el celular cierra la app. Solo el del último entrenamiento: no son datos, son números a medio cargar.

import type { Draft } from './setRows';

type Drafts = Record<number, Draft>;
type Store = Pick<Storage, 'getItem' | 'setItem'>;

const KEY = 'gym-drafts';

function read(workoutId: string, store: Store): Record<string, Drafts> {
  try {
    const saved = JSON.parse(store.getItem(KEY) ?? 'null');
    return saved?.workoutId === workoutId && saved.exercises ? saved.exercises : {};
  } catch {
    return {};
  }
}

export function loadDrafts(workoutId: string, exerciseId: string, store: Store = localStorage): Drafts {
  return read(workoutId, store)[exerciseId] ?? {};
}

export function saveDrafts(workoutId: string, exerciseId: string, drafts: Drafts, store: Store = localStorage): void {
  try {
    store.setItem(KEY, JSON.stringify({ workoutId, exercises: { ...read(workoutId, store), [exerciseId]: drafts } }));
  } catch {
    // sin lugar o en modo privado: queda solo en la pantalla
  }
}
