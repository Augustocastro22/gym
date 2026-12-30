// Única parte de la app que lee y guarda datos, en el celular (IndexedDB).
// La nube (sync.ts y cloud.ts) sube y baja estos mismos registros, sin que el resto de la app se entere.

import Dexie, { type Table } from 'dexie';
import { newId, now } from '../lib/ids';
import { equipmentOf, guessEquipment, unitFor, unitOf, type Equipment, type Unit, type WeightUnit } from './equipment';
import type { SharedItem, SharedRoutine } from '../lib/shareLink';
import { DEFAULT_COMBOS, DEFAULT_EXERCISES, seedId } from './defaults';
import {
  LEGACY_DAY_TYPES,
  sameGroups,
  sortGroups,
  type Base,
  type Combo,
  type Routine,
  type RoutineItem,
  type Exercise,
  type MuscleGroup,
  type WeekGoal,
  type Workout,
  type WorkoutSet,
} from './types';

interface Meta {
  key: string;
  value: string;
}

class GymDB extends Dexie {
  exercises!: Table<Exercise, string>;
  workouts!: Table<Workout, string>;
  sets!: Table<WorkoutSet, string>;
  weekGoals!: Table<WeekGoal, string>;
  combos!: Table<Combo, string>;
  routines!: Table<Routine, string>;
  meta!: Table<Meta, string>;

  constructor() {
    super('gym-tracker');
    this.version(1).stores({
      exercises: 'id, name, group, updatedAt',
      workouts: 'id, date, updatedAt',
      sets: 'id, workoutId, exerciseId, date, updatedAt',
      weekGoals: 'id, weekStart, updatedAt',
      meta: 'key',
    });
    // Versión 2: los entrenamientos pasan de un tipo de día fijo a músculos combinables.
    this.version(2)
      .stores({ combos: 'id, updatedAt' })
      .upgrade((tx) =>
        tx
          .table('workouts')
          .toCollection()
          .modify((w: Workout & { dayType?: string }) => {
            if (!Array.isArray(w.groups)) w.groups = LEGACY_DAY_TYPES[w.dayType ?? ''] ?? [];
            delete w.dayType;
          }),
      );
    // Versión 3: rutinas guardadas.
    this.version(3).stores({ routines: 'id, updatedAt' });
  }
}

export const db = new GymDB();

/** Tablas que se sincronizan con la nube (meta queda solo en el celular). */
export const SYNCED_KINDS = ['exercises', 'workouts', 'sets', 'weekGoals', 'combos', 'routines'] as const;
export type Kind = (typeof SYNCED_KINDS)[number];

export function syncedTable(kind: Kind): Table<Base, string> {
  return db[kind] as unknown as Table<Base, string>;
}

export interface MergeResult {
  added: number;
  updated: number;
  unchanged: number;
}

/**
 * Suma registros que vienen de la nube. Nada se pisa con algo más viejo:
 * de cada registro queda la versión modificada más recientemente.
 */
export async function mergeRecords(batches: [Kind, Base[]][]): Promise<MergeResult> {
  const result: MergeResult = { added: 0, updated: 0, unchanged: 0 };
  await db.transaction('rw', SYNCED_KINDS.map(syncedTable), async () => {
    for (const [kind, records] of batches) {
      const table = syncedTable(kind);
      for (const incoming of records) {
        if (!incoming || typeof incoming.id !== 'string' || typeof incoming.updatedAt !== 'string') continue;
        const current = await table.get(incoming.id);
        if (!current) {
          await table.add(incoming);
          result.added++;
        } else if (incoming.updatedAt > current.updatedAt) {
          await table.put(incoming);
          result.updated++;
        } else {
          result.unchanged++;
        }
      }
    }
  });
  return result;
}

function base(): Base {
  const t = now();
  return { id: newId(), createdAt: t, updatedAt: t, deleted: 0 };
}

const alive = <T extends Base>(r: T) => r.deleted === 0;

// ---------- Ejercicios ----------

export async function listExercises(): Promise<Exercise[]> {
  const all = await db.exercises.filter(alive).toArray();
  return all.sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

export function getExercise(id: string): Promise<Exercise | undefined> {
  return db.exercises.get(id);
}

const normalize = (s: string) =>
  s
    .trim()
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ');

/** Crea el ejercicio, o devuelve el que ya existe con el mismo nombre (sin importar mayúsculas ni tildes). */
export async function createExercise(name: string, group: MuscleGroup, equipment?: Equipment): Promise<Exercise> {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) throw new Error('El ejercicio necesita un nombre');
  const existing = (await listExercises()).find((e) => normalize(e.name) === normalize(clean));
  if (existing) return existing;
  const exercise: Exercise = { ...base(), name: clean, group, equipment: equipment ?? guessEquipment(clean) };
  await db.exercises.add(exercise);
  return exercise;
}

export async function renameExercise(id: string, name: string): Promise<void> {
  const clean = name.trim().replace(/\s+/g, ' ');
  const exercise = await db.exercises.get(id);
  if (!clean || !exercise) return;
  // Con qué se hace no cambia por cambiarle el nombre.
  await db.exercises.update(id, { name: clean, equipment: equipmentOf(exercise), updatedAt: now() });
}

export async function setEquipment(id: string, equipment: Equipment): Promise<void> {
  await db.exercises.update(id, { equipment, updatedAt: now() });
}

/** Kilos o libras para las próximas series del ejercicio. Lo ya cargado no cambia. */
export async function setWeightUnit(id: string, weightUnit: WeightUnit): Promise<void> {
  await db.exercises.update(id, { weightUnit, updatedAt: now() });
}

/** Cuánto pesa cada ladrillo, para las próximas series (null: no se sabe). Lo ya cargado no cambia. */
export async function setPlate(id: string, weight: number | null, unit: WeightUnit): Promise<void> {
  const known = weight !== null && weight > 0;
  await db.exercises.update(id, {
    plateWeight: known ? weight : undefined,
    plateUnit: known ? unit : undefined,
    updatedAt: now(),
  });
}

export { normalize as normalizeName };

// ---------- Entrenamientos ----------

export async function workoutForDate(date: string): Promise<Workout | undefined> {
  const list = await db.workouts.where('date').equals(date).filter(alive).toArray();
  return list[0];
}

export function getWorkout(id: string): Promise<Workout | undefined> {
  return db.workouts.get(id);
}

/** Devuelve el entrenamiento de esa fecha o crea uno nuevo. */
export async function startWorkout(date: string, groups: MuscleGroup[], routineId?: string): Promise<Workout> {
  const existing = await workoutForDate(date);
  if (existing) {
    // Si ya había un entrenamiento hoy y se elige una rutina, se le suma.
    if (routineId && existing.routineId !== routineId) {
      const merged = sortGroups([...existing.groups, ...groups]);
      await db.workouts.update(existing.id, { routineId, groups: merged, updatedAt: now() });
      return { ...existing, routineId, groups: merged };
    }
    return existing;
  }
  const workout: Workout = { ...base(), date, groups: sortGroups(groups), note: '', ...(routineId ? { routineId } : {}) };
  await db.workouts.add(workout);
  return workout;
}

export async function updateWorkout(id: string, changes: Partial<Pick<Workout, 'groups' | 'note' | 'supersets'>>): Promise<void> {
  const clean = changes.groups ? { ...changes, groups: sortGroups(changes.groups) } : changes;
  await db.workouts.update(id, { ...clean, updatedAt: now() });
}

// ---------- Combinaciones guardadas ----------

export async function listCombos(): Promise<Combo[]> {
  const list = await db.combos.filter(alive).toArray();
  return list.sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt));
}

// ---------- Rutinas ----------

export async function listRoutines(): Promise<Routine[]> {
  const list = await db.routines.filter(alive).toArray();
  return list.sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt));
}

export function getRoutine(id: string): Promise<Routine | undefined> {
  return db.routines.get(id);
}

export interface RoutineDraft {
  name: string;
  groups: MuscleGroup[];
  items: RoutineItem[];
}

function cleanDraft(draft: RoutineDraft): RoutineDraft {
  return {
    name: draft.name.trim().replace(/\s+/g, ' ') || 'Rutina',
    groups: sortGroups(draft.groups),
    items: draft.items.map((i) => ({
      exerciseId: i.exerciseId,
      sets: i.sets && i.sets > 0 ? Math.round(i.sets) : null,
      reps: i.reps.trim(),
    })),
  };
}

export async function createRoutine(draft: RoutineDraft, sharedKey?: string): Promise<Routine> {
  const count = (await listRoutines()).length;
  const routine: Routine = { ...base(), ...cleanDraft(draft), order: count, ...(sharedKey ? { sharedKey } : {}) };
  await db.routines.add(routine);
  return routine;
}

export async function updateRoutine(id: string, draft: RoutineDraft): Promise<void> {
  await db.routines.update(id, { ...cleanDraft(draft), updatedAt: now() });
}

export async function deleteRoutine(id: string): Promise<void> {
  await db.routines.update(id, { deleted: 1, updatedAt: now() });
}

// ---------- Rutinas compartidas por enlace ----------

/** La misma en la rutina original y en todas sus copias. */
function shareKey(r: Routine): string {
  return r.sharedKey ?? r.id.replace(/-/g, '').slice(0, 12);
}

/** Lo que viaja en el enlace. Los ejercicios van con nombre, músculo y equipo: el otro celular puede no tenerlos. */
export async function routineToShare(id: string): Promise<SharedRoutine | undefined> {
  const routine = await getRoutine(id);
  if (!routine || routine.deleted) return undefined;
  const exercises = new Map((await listExercises()).map((e) => [e.id, e]));
  const items = routine.items.flatMap((i): SharedItem[] => {
    const e = exercises.get(i.exerciseId);
    if (!e) return [];
    const renamed = e.id.startsWith('seed-') && e.id !== seedId(e.name);
    return [
      {
        name: e.name,
        group: e.group,
        equipment: equipmentOf(e),
        ...(renamed ? { seed: e.id } : {}),
        sets: i.sets,
        reps: i.reps,
      },
    ];
  });
  return { key: shareKey(routine), name: routine.name, groups: routine.groups, items };
}

/** El ejercicio propio que corresponde: el del mismo nombre o, si cambió de nombre en algún celular, el original. */
function findShared(item: SharedItem, own: Exercise[]): Exercise | undefined {
  const name = normalize(item.name);
  const seed = item.seed ?? seedId(item.name);
  return own.find((e) => normalize(e.name) === name) ?? own.find((e) => e.id === seed);
}

export interface SharedPreview {
  /** Ejercicio propio de cada renglón, en orden. Sin ejercicio: se crea al guardar. */
  exercises: (Exercise | undefined)[];
  /** La misma rutina, si ya está guardada. */
  saved?: Routine;
  /** Está guardada pero cambió: acá o en el celular de quien la mandó. */
  changed: boolean;
}

/** Compara la rutina del enlace con lo que hay en el celular, sin guardar nada. */
export async function previewShared(shared: SharedRoutine): Promise<SharedPreview> {
  const own = await listExercises();
  const exercises = shared.items.map((i) => findShared(i, own));
  const same = (r: Routine) =>
    normalize(r.name) === normalize(shared.name) &&
    sameGroups(r.groups, shared.groups) &&
    r.items.length === shared.items.length &&
    r.items.every((i, n) => {
      const s = shared.items[n];
      return i.exerciseId === exercises[n]?.id && i.sets === s.sets && i.reps === s.reps;
    });
  const routines = await listRoutines();
  const identical = routines.find(same);
  const saved = identical ?? routines.find((r) => shareKey(r) === shared.key);
  return { exercises, saved, changed: !!saved && !identical };
}

/** Guarda una copia propia y crea los ejercicios que falten. Si ya estaba igual, devuelve la que hay. */
export async function saveShared(shared: SharedRoutine): Promise<Routine> {
  return db.transaction('rw', [db.exercises, db.routines], async () => {
    const { exercises, saved, changed } = await previewShared(shared);
    if (saved && !changed) return saved;
    const items: RoutineItem[] = [];
    for (const [n, i] of shared.items.entries()) {
      const exercise = exercises[n] ?? (await createExercise(i.name, i.group, i.equipment));
      items.push({ exerciseId: exercise.id, sets: i.sets, reps: i.reps });
    }
    return createRoutine({ name: shared.name, groups: shared.groups, items }, shared.key);
  });
}

/** Guarda la combinación si no existe ya una con los mismos músculos. */
export async function saveCombo(groups: MuscleGroup[]): Promise<Combo | undefined> {
  if (groups.length === 0) return undefined;
  const list = await listCombos();
  const existing = list.find((c) => sameGroups(c.groups, groups));
  if (existing) return existing;
  const combo: Combo = { ...base(), groups: sortGroups(groups), order: list.length };
  await db.combos.add(combo);
  return combo;
}

export async function deleteCombo(id: string): Promise<void> {
  await db.combos.update(id, { deleted: 1, updatedAt: now() });
}

// ---------- Datos que trae la app ----------

const SEED_VERSION = '1';
// Fecha fija y vieja: así, al sincronizar un celular nuevo, lo que trae la app nunca pisa
// un ejercicio o una combinación que ya se cambió o se borró en otro.
const SEED_DATE = '2026-01-01T00:00:00.000Z';

/**
 * Carga los ejercicios típicos y las combinaciones de siempre la primera vez que se abre la app.
 * No duplica ejercicios que ya existan con el mismo nombre, y no vuelve a cargar nada que se haya borrado.
 */
export async function ensureDefaults(): Promise<void> {
  await db.transaction('rw', [db.exercises, db.combos, db.meta], async () => {
    if ((await getMeta('seed:exercises')) !== SEED_VERSION) {
      const existing = await db.exercises.toArray();
      const names = new Set(existing.map((e) => normalize(e.name)));
      const ids = new Set(existing.map((e) => e.id));
      const t = SEED_DATE;
      for (const [group, list] of Object.entries(DEFAULT_EXERCISES) as [MuscleGroup, string[]][]) {
        for (const name of list) {
          const id = seedId(name);
          if (ids.has(id) || names.has(normalize(name))) continue;
          await db.exercises.add({ id, createdAt: t, updatedAt: t, deleted: 0, name, group });
        }
      }
      await setMeta('seed:exercises', SEED_VERSION);
    }
    if ((await getMeta('seed:combos')) !== SEED_VERSION) {
      const existing = await db.combos.toArray();
      const t = SEED_DATE;
      for (const [i, groups] of DEFAULT_COMBOS.entries()) {
        const id = seedId(groups.join(' '));
        if (existing.some((c) => c.id === id || sameGroups(c.groups, groups))) continue;
        await db.combos.add({ id, createdAt: t, updatedAt: t, deleted: 0, groups: sortGroups(groups), order: i });
      }
      await setMeta('seed:combos', SEED_VERSION);
    }
  });
}

export async function recentWorkouts(limit: number): Promise<Workout[]> {
  const list = await db.workouts.orderBy('date').reverse().filter(alive).limit(limit).toArray();
  return list;
}

// ---------- Series ----------

export async function setsForWorkout(workoutId: string): Promise<WorkoutSet[]> {
  const list = await db.sets.where('workoutId').equals(workoutId).filter(alive).toArray();
  // Por momento de carga; si dos series se guardaron en el mismo milisegundo, por número de serie.
  return list.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.order - b.order);
}

export function allSets(): Promise<WorkoutSet[]> {
  return db.sets.filter(alive).toArray();
}

export async function setsForExercise(exerciseId: string): Promise<WorkoutSet[]> {
  return db.sets.where('exerciseId').equals(exerciseId).filter(alive).toArray();
}

/** Series del último día anterior a `beforeDate` en que se hizo el ejercicio. */
export async function lastSessionSets(exerciseId: string, beforeDate: string): Promise<WorkoutSet[]> {
  const previous = (await setsForExercise(exerciseId)).filter((s) => s.date < beforeDate);
  if (previous.length === 0) return [];
  const lastDate = previous.reduce((max, s) => (s.date > max ? s.date : max), previous[0].date);
  return previous.filter((s) => s.date === lastDate).sort((a, b) => a.order - b.order);
}

export async function addSet(workout: Workout, exerciseId: string, weight: number, reps: number): Promise<WorkoutSet> {
  const sameExercise = (await setsForWorkout(workout.id)).filter((s) => s.exerciseId === exerciseId);
  const order = sameExercise.reduce((max, s) => Math.max(max, s.order), 0) + 1;
  const exercise = await db.exercises.get(exerciseId);
  const unit = exercise ? unitFor(exercise) : 'kg';
  const set: WorkoutSet = {
    ...base(),
    workoutId: workout.id,
    exerciseId,
    date: workout.date,
    order,
    weight,
    unit,
    reps,
    ...(unit === 'ladrillos' ? plateOf(exercise) : {}),
  };
  await db.sets.add(set);
  return set;
}

/** Cambia una serie ya cargada. La unidad solo se toca si se pasa. */
export async function updateSet(id: string, weight: number, reps: number, unit?: Unit): Promise<void> {
  await db.sets.update(id, { weight, reps, ...(unit ? { unit } : {}), updatedAt: now() });
}

function plateOf(exercise?: Exercise): Pick<WorkoutSet, 'plateWeight' | 'plateUnit'> {
  if (!exercise?.plateWeight) return {};
  return { plateWeight: exercise.plateWeight, plateUnit: exercise.plateUnit ?? 'kg' };
}

/**
 * Corrige series que se anotaron como peso y eran ladrillos, o al revés, sin tocar los números.
 * Kilos y libras no se mezclan acá: las dos son peso y se corrigen editando la serie.
 */
export async function convertSets(exerciseId: string, unit: Unit): Promise<void> {
  const t = now();
  await db.transaction('rw', [db.sets, db.exercises], async () => {
    const plate = unit === 'ladrillos' ? plateOf(await db.exercises.get(exerciseId)) : {};
    for (const s of await setsForExercise(exerciseId)) {
      if ((unitOf(s) === 'ladrillos') !== (unit === 'ladrillos')) {
        await db.sets.update(s.id, { unit, ...plate, updatedAt: t });
      }
    }
  });
}

/** Pone el peso del ladrillo del ejercicio en las series que no lo tienen o, con `all`, en todas. */
export async function applyPlate(exerciseId: string, all = false): Promise<void> {
  const t = now();
  await db.transaction('rw', [db.sets, db.exercises], async () => {
    const plate = plateOf(await db.exercises.get(exerciseId));
    if (!plate.plateWeight) return;
    for (const s of await setsForExercise(exerciseId)) {
      if (unitOf(s) === 'ladrillos' && (all || !s.plateWeight)) await db.sets.update(s.id, { ...plate, updatedAt: t });
    }
  });
}

/** Marca la serie como borrada y renumera las que quedan de ese ejercicio. */
export async function deleteSet(id: string): Promise<void> {
  await db.transaction('rw', db.sets, async () => {
    const set = await db.sets.get(id);
    if (!set) return;
    const t = now();
    await db.sets.update(id, { deleted: 1, updatedAt: t });
    const rest = (await db.sets.where('workoutId').equals(set.workoutId).filter(alive).toArray())
      .filter((s) => s.exerciseId === set.exerciseId)
      .sort((a, b) => a.order - b.order);
    for (const [i, s] of rest.entries()) {
      if (s.order !== i + 1) await db.sets.update(s.id, { order: i + 1, updatedAt: t });
    }
  });
}

/** Fechas distintas con al menos una serie cargada, entre `from` y `to` inclusive. */
export async function trainedDates(from: string, to: string): Promise<Set<string>> {
  const list = await db.sets.where('date').between(from, to, true, true).filter(alive).toArray();
  return new Set(list.map((s) => s.date));
}

// ---------- Meta semanal ----------

export async function getWeekGoal(weekStart: string): Promise<WeekGoal | undefined> {
  const list = await db.weekGoals.where('weekStart').equals(weekStart).filter(alive).toArray();
  // Si se cargó en dos celulares antes de sincronizar, vale la última.
  return list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
}

export async function setWeekGoal(weekStart: string, days: number): Promise<void> {
  const existing = await getWeekGoal(weekStart);
  if (existing) {
    await db.weekGoals.update(existing.id, { days, updatedAt: now() });
  } else {
    await db.weekGoals.add({ ...base(), weekStart, days });
  }
}

// ---------- Datos internos de la app (no se suben) ----------

export async function getMeta(key: string): Promise<string | undefined> {
  return (await db.meta.get(key))?.value;
}

export async function setMeta(key: string, value: string): Promise<void> {
  await db.meta.put({ key, value });
}
