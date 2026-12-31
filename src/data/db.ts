// Única parte de la app que lee y guarda datos, en el celular (IndexedDB).
// La nube (sync.ts y cloud.ts) sube y baja estos mismos registros, sin que el resto de la app se entere.

import Dexie, { type Table } from 'dexie';
import { newId, now } from '../lib/ids';
import {
  choosesLoad,
  equipmentOf,
  guessEquipment,
  loadFor,
  loadOf,
  unitFor,
  unitOf,
  type Equipment,
  type Load,
  type Unit,
  type WeightUnit,
} from './equipment';
import { isTimed, timeGoal, withTimeUnit } from '../lib/duration';
import { betterName, matchExercise } from '../lib/matchExercise';
import type { SharedItem, SharedRoutine } from '../lib/shareLink';
import { groupPlans } from './plans';
import { CATALOG, DEFAULT_COMBOS, otherNames, seedId, type CatalogEntry } from './defaults';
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

/** Foto propia de un ejercicio. No va con los demás registros: la sube y la baja photoSync.ts. */
export interface Photo {
  id: string;
  type: string;
  bytes?: ArrayBuffer; // falta en las que solo quedan para avisarle a la nube que las borre
  pending: '' | 'subir' | 'borrar';
}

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
  photos!: Table<Photo, string>;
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
    // Versión 4: fotos propias de los ejercicios.
    this.version(4).stores({ photos: 'id, pending' });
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
export async function createExercise(
  name: string,
  group: MuscleGroup,
  equipment?: Equipment,
  measure?: Exercise['measure'],
): Promise<Exercise> {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) throw new Error('El ejercicio necesita un nombre');
  const existing = (await listExercises()).find((e) => normalize(e.name) === normalize(clean));
  if (existing) return existing;
  const exercise: Exercise = { ...base(), name: clean, group, equipment: equipment ?? guessEquipment(clean), ...(measure ? { measure } : {}) };
  await db.exercises.add(exercise);
  return exercise;
}

export async function renameExercise(id: string, name: string): Promise<void> {
  const clean = name.trim().replace(/\s+/g, ' ');
  const exercise = await db.exercises.get(id);
  if (!clean || !exercise) return;
  // Con qué se hace y qué se cuenta no cambia por cambiarle el nombre.
  // El nombre viejo queda como otro nombre, para que se siga encontrando.
  const aliases = withAliases(exercise.aliases, [exercise.name], clean);
  await db.exercises.update(id, {
    name: clean,
    aliases,
    equipment: equipmentOf(exercise),
    ...(isTimed(exercise) ? { measure: 'tiempo' as const } : {}),
    updatedAt: now(),
  });
}

/** Suma otros nombres sin repetir, y sin el que ya es el principal. */
function withAliases(current: string[] | undefined, added: string[], name: string): string[] {
  const seen = new Set([seedId(name)]);
  return [...(current ?? []), ...added].filter((a) => !seen.has(seedId(a)) && seen.add(seedId(a)));
}

/**
 * Recuerda que "name" es este ejercicio, para la próxima rutina que lo nombre así.
 * Si antes se había aprendido para otro, deja de serlo.
 */
export async function learnName(exerciseId: string, name: string): Promise<void> {
  const clean = name.trim().replace(/\s+/g, ' ');
  // Con tantos números es un renglón mal separado ("Banco plano 4 12-12-10-10"), no un nombre.
  if ((clean.match(/\d/g) ?? []).length > 4) return;
  await db.transaction('rw', db.exercises, async () => {
    const list = await listExercises();
    const exercise = list.find((e) => e.id === exerciseId);
    if (!clean || !exercise || matchExercise(clean, list)?.id === exerciseId) return;
    const key = seedId(clean);
    // Es el nombre de otro ejercicio: se lo cambió a propósito por este, no son el mismo.
    if (list.some((e) => seedId(e.name) === key)) return;
    const t = now();
    for (const e of list) {
      if (e.id === exerciseId) await db.exercises.update(e.id, { aliases: withAliases(e.aliases, [clean], e.name), updatedAt: t });
      else if (e.aliases?.some((a) => seedId(a) === key))
        await db.exercises.update(e.id, { aliases: e.aliases.filter((a) => seedId(a) !== key), updatedAt: t });
    }
  });
}

// ---------- Ejercicios repetidos ----------

/** Pasa las series y las rutinas de un ejercicio a otro. Se llama dentro de una transacción. */
async function moveHistory(fromId: string, intoId: string): Promise<void> {
  const t = now();
  const moved = await db.sets.where('exerciseId').equals(fromId).filter(alive).toArray();
  for (const s of moved) await db.sets.update(s.id, { exerciseId: intoId, updatedAt: t });
  // Si un día se hicieron los dos, las series quedan numeradas en el orden en que se cargaron.
  for (const workoutId of new Set(moved.map((s) => s.workoutId))) {
    const day = (await setsForWorkout(workoutId)).filter((s) => s.exerciseId === intoId);
    for (const [i, s] of day.entries()) if (s.order !== i + 1) await db.sets.update(s.id, { order: i + 1, updatedAt: t });
  }
  for (const r of await listRoutines()) {
    if (!r.items.some((i) => i.exerciseId === fromId)) continue;
    const seen = new Set<string>();
    const items = r.items
      .map((i) => (i.exerciseId === fromId ? { ...i, exerciseId: intoId } : i))
      .filter((i) => i.exerciseId !== intoId || (!seen.has(intoId) && seen.add(intoId)));
    await db.routines.update(r.id, { items, updatedAt: t });
  }
}

/** Une dos ejercicios que son el mismo: todo pasa a `intoId` y el otro queda borrado, sin perder series. */
export async function mergeExercises(fromId: string, intoId: string): Promise<void> {
  if (fromId === intoId) return;
  await db.transaction('rw', [db.exercises, db.sets, db.routines, db.photos], async () => {
    const [from, into] = await db.exercises.bulkGet([fromId, intoId]);
    if (!from || !into || from.deleted || into.deleted) return;
    await moveHistory(fromId, intoId);
    const t = now();
    if (from.photoId && into.photoId) await dropPhoto(from.photoId);
    await db.exercises.update(intoId, {
      aliases: withAliases(into.aliases, [from.name, ...(from.aliases ?? [])], into.name),
      ...(from.photoId && !into.photoId ? { photoId: from.photoId } : {}),
      ...(from.plateWeight && !into.plateWeight ? { plateWeight: from.plateWeight, plateUnit: from.plateUnit } : {}),
      ...(from.barWeight && !into.barWeight ? { barWeight: from.barWeight, barUnit: from.barUnit } : {}),
      ...(from.stack && !into.stack ? { stack: from.stack } : {}),
      ...(from.load && !into.load ? { load: from.load } : {}),
      ...(from.measure && !into.measure ? { measure: from.measure } : {}),
      updatedAt: t,
    });
    await db.exercises.update(fromId, { deleted: 1, mergedInto: intoId, photoId: undefined, updatedAt: t });
  });
}

/**
 * Se llama después de bajar de la nube:
 * - lo que otro celular cargó en un ejercicio que acá ya se había unido (o al revés) pasa al que quedó;
 * - si un celular nuevo cargó un ejercicio de la app que la persona ya tenía creado con el mismo nombre,
 *   queda el de la persona. Solo si el otro no se usó nunca.
 */
export async function tidyExercises(): Promise<void> {
  await db.transaction('rw', [db.exercises, db.sets, db.routines], async () => {
    const all = await db.exercises.toArray();
    const byId = new Map(all.map((e) => [e.id, e]));
    const used = new Set<unknown>(await db.sets.orderBy('exerciseId').uniqueKeys());
    const inRoutine = new Set((await listRoutines()).flatMap((r) => r.items.map((i) => i.exerciseId)));
    for (const e of all) {
      if (!e.mergedInto || !(used.has(e.id) || inRoutine.has(e.id))) continue;
      const seen = new Set([e.id]);
      let target = byId.get(e.mergedInto);
      while (target?.mergedInto && !seen.has(target.id)) {
        seen.add(target.id);
        target = byId.get(target.mergedInto);
      }
      if (target && !target.deleted) await moveHistory(e.id, target.id);
    }
    const own = new Map(all.filter((e) => alive(e) && !e.id.startsWith('seed-')).map((e) => [normalize(e.name), e]));
    for (const e of all) {
      const twin = own.get(normalize(e.name));
      if (!twin || e.deleted || e.updatedAt !== SEED_DATE || used.has(e.id) || inRoutine.has(e.id)) continue;
      await db.exercises.update(e.id, { deleted: 1, mergedInto: twin.id, updatedAt: now() });
    }
  });
}

export interface NameSuggestion {
  /** El que creó la persona. */
  exercise: Exercise;
  /** Cómo lo llama la app. */
  entry: CatalogEntry;
  /** El de la app, si también está: hay que unirlos. Si no, alcanza con renombrar. */
  existing?: Exercise;
}

/** Ejercicios creados por la persona que la app ya conoce con otro nombre. */
export async function nameSuggestions(): Promise<NameSuggestion[]> {
  const list = await listExercises();
  return list.flatMap((exercise) => {
    if (exercise.nameChecked) return [];
    const entry = betterName(exercise);
    if (!entry) return [];
    const existing =
      list.find((e) => e.id === entry.id) ?? list.find((e) => e.id !== exercise.id && normalize(e.name) === normalize(entry.name));
    return [{ exercise, entry, existing }];
  });
}

export async function acceptSuggestion({ exercise, entry, existing }: NameSuggestion): Promise<void> {
  if (existing) await mergeExercises(exercise.id, existing.id);
  else await renameExercise(exercise.id, entry.name);
}

/** "No es el mismo": no se vuelve a preguntar, y el de la app se carga si se había salteado. */
export async function rejectSuggestion({ exercise, entry }: NameSuggestion): Promise<void> {
  await db.transaction('rw', db.exercises, async () => {
    await db.exercises.update(exercise.id, { nameChecked: 1, updatedAt: now() });
    if (!(await db.exercises.get(entry.id))) await db.exercises.add(seedExercise(entry));
  });
}

// ---------- Fotos propias ----------

/** La foto deja de usarse acá. Si ya estaba en la nube, queda anotado que hay que borrarla. */
async function dropPhoto(id: string): Promise<void> {
  const photo = await db.photos.get(id);
  if (photo?.pending === 'subir') await db.photos.delete(id);
  else await db.photos.put({ id, type: photo?.type ?? 'image/jpeg', pending: 'borrar' });
}

export function getPhoto(id: string): Promise<Photo | undefined> {
  return db.photos.get(id);
}

/** Pone o cambia la foto de un ejercicio; con null la saca. Cada foto tiene su id y no cambia más. */
export async function setPhoto(exerciseId: string, photo: Pick<Photo, 'bytes' | 'type'> | null): Promise<void> {
  await db.transaction('rw', [db.exercises, db.photos], async () => {
    const exercise = await db.exercises.get(exerciseId);
    if (!exercise) return;
    if (exercise.photoId) await dropPhoto(exercise.photoId);
    const photoId = photo ? newId() : undefined;
    if (photo && photoId) await db.photos.add({ id: photoId, type: photo.type, bytes: photo.bytes, pending: 'subir' });
    await db.exercises.update(exerciseId, { photoId, updatedAt: now() });
  });
}

export async function setEquipment(id: string, equipment: Equipment): Promise<void> {
  await db.exercises.update(id, { equipment, updatedAt: now() });
}

/** Contar repeticiones o tiempo en las próximas series. Lo ya cargado no cambia: ver convertTimed(). */
export async function setMeasure(id: string, measure: NonNullable<Exercise['measure']>): Promise<void> {
  await db.exercises.update(id, { measure, updatedAt: now() });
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

/** En un ejercicio de ladrillos, anotar la cantidad o el peso en las próximas series. Lo ya cargado no cambia: ver convertSets(). */
export async function setStack(id: string, stack: NonNullable<Exercise['stack']>): Promise<void> {
  await db.exercises.update(id, { stack, updatedAt: now() });
}

/** Anotar un lado o el total en las próximas series. Lo ya cargado no cambia: ver convertLoad(). */
export async function setLoad(id: string, load: Load): Promise<void> {
  await db.exercises.update(id, { load, updatedAt: now() });
}

/** Cuánto pesa la barra (o la máquina vacía), para las próximas series (null: no se sabe). Lo ya cargado no cambia. */
export async function setBar(id: string, weight: number | null, unit: WeightUnit): Promise<void> {
  const known = weight !== null && weight > 0;
  await db.exercises.update(id, {
    barWeight: known ? weight : undefined,
    barUnit: known ? unit : undefined,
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

export async function updateWorkout(id: string, changes: Partial<Pick<Workout, 'groups' | 'note' | 'supersets' | 'swaps' | 'skipped' | 'removedRows'>>): Promise<void> {
  const clean = changes.groups ? { ...changes, groups: sortGroups(changes.groups) } : changes;
  await db.workouts.update(id, { ...clean, updatedAt: now() });
}

/**
 * Cambia la rutina de un entrenamiento ya empezado (o la saca, sin `routineId`). Las series hechas no se tocan.
 * Lo que se cambió, quitó o intercaló era de la rutina anterior, así que se limpia.
 */
export async function changeRoutine(workoutId: string, routineId?: string): Promise<void> {
  const workout = await getWorkout(workoutId);
  if (!workout) return;
  const routine = routineId ? await getRoutine(routineId) : undefined;
  const used = new Set((await setsForWorkout(workoutId)).map((s) => s.exerciseId));
  const done = (await listExercises()).filter((e) => used.has(e.id)).map((e) => e.group);
  const groups = [...new Set([...(routine?.groups ?? []), ...done])];
  await db.workouts.update(workoutId, {
    routineId: routine?.id,
    groups: groups.length > 0 ? sortGroups(groups) : workout.groups,
    swaps: undefined,
    skipped: undefined,
    removedRows: undefined,
    supersets: undefined,
    updatedAt: now(),
  });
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

/** `planId`: para que sea un día más de una rutina (ver planIdOf). */
export async function createRoutine(draft: RoutineDraft, extra: { planId?: string; sharedKey?: string } = {}): Promise<Routine> {
  const order = Math.max(-1, ...(await listRoutines()).map((r) => r.order)) + 1;
  const { planId, sharedKey } = extra;
  const routine: Routine = {
    ...base(),
    ...cleanDraft(draft),
    order,
    ...(planId ? { planId } : {}),
    ...(sharedKey ? { sharedKey } : {}),
  };
  await db.routines.add(routine);
  return routine;
}

/** Guarda juntos los días de una rutina. */
export async function createPlan(drafts: RoutineDraft[]): Promise<Routine[]> {
  return db.transaction('rw', db.routines, async () => {
    const planId = drafts.length > 1 ? newId() : undefined;
    const days: Routine[] = [];
    for (const d of drafts) days.push(await createRoutine(d, { planId }));
    return days;
  });
}

/** El planId de la rutina a la que pertenece ese día, para sumarle otro. Si todavía no tenía, se le pone a todos sus días. */
export async function planIdOf(dayId: string): Promise<string | undefined> {
  return db.transaction('rw', db.routines, async () => {
    const plan = groupPlans(await listRoutines()).find((p) => p.days.some((d) => d.id === dayId));
    if (!plan) return undefined;
    const planId = plan.days.find((d) => d.planId)?.planId ?? newId();
    for (const d of plan.days) if (d.planId !== planId) await db.routines.update(d.id, { planId, updatedAt: now() });
    return planId;
  });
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
        // Con la unidad, el otro celular sabe que es por tiempo aunque el ejercicio sea nuevo ahí.
        reps: (isTimed(e, { target: i }) && timeGoal(e, i.reps)) || i.reps,
      },
    ];
  });
  return { key: shareKey(routine), name: routine.name, groups: routine.groups, items };
}

/** El ejercicio propio que corresponde: el del mismo nombre; si cambió de nombre en algún celular, el original; o el que se llama así de otra forma. */
function findShared(item: SharedItem, own: Exercise[]): Exercise | undefined {
  const name = normalize(item.name);
  const seed = item.seed ?? seedId(item.name);
  const key = seedId(item.name);
  return (
    own.find((e) => normalize(e.name) === name) ??
    own.find((e) => e.id === seed) ??
    own.find((e) => otherNames(e).some((n) => seedId(n) === key))
  );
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
      const own = exercises[n];
      if (!own || i.exerciseId !== own.id || i.sets !== s.sets) return false;
      return i.reps === s.reps || (isTimed(own, { target: i }) && withTimeUnit(i.reps) === withTimeUnit(s.reps));
    });
  const routines = await listRoutines();
  const identical = routines.find(same);
  const saved = identical ?? routines.find((r) => shareKey(r) === shared.key);
  return { exercises, saved, changed: !!saved && !identical };
}

/** Guarda una copia propia y crea los ejercicios que falten. Si ya estaba igual, devuelve la que hay. */
export async function saveShared(shared: SharedRoutine, planId?: string): Promise<Routine> {
  return db.transaction('rw', [db.exercises, db.routines], async () => {
    const { exercises, saved, changed } = await previewShared(shared);
    if (saved && !changed) return saved;
    const items: RoutineItem[] = [];
    for (const [n, i] of shared.items.entries()) {
      const exercise = exercises[n] ?? (await createExercise(i.name, i.group, i.equipment));
      items.push({ exerciseId: exercise.id, sets: i.sets, reps: i.reps });
    }
    return createRoutine({ name: shared.name, groups: shared.groups, items }, { planId, sharedKey: shared.key });
  });
}

/**
 * Guarda los días de un enlace como una rutina. `joinId`: un día que ya se tenía de esa misma rutina,
 * para sumarle los que faltan en vez de armar otra.
 */
export async function saveSharedDays(days: SharedRoutine[], joinId?: string): Promise<Routine[]> {
  return db.transaction('rw', [db.exercises, db.routines], async () => {
    const planId = (joinId && (await planIdOf(joinId))) || (days.length > 1 ? newId() : undefined);
    const saved: Routine[] = [];
    for (const d of days) saved.push(await saveShared(d, planId));
    return saved;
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

// Subirla cuando se agregan ejercicios a defaults.ts. Versión 2 (30/12/2026): los de rutinas reales.
const SEED_VERSION = '2';
const COMBOS_VERSION = '1';
// Fecha fija y vieja: así, al sincronizar un celular nuevo, lo que trae la app nunca pisa
// un ejercicio o una combinación que ya se cambió o se borró en otro.
const SEED_DATE = '2026-01-01T00:00:00.000Z';

function seedExercise({ id, name, group, equipment }: CatalogEntry): Exercise {
  return { id, createdAt: SEED_DATE, updatedAt: SEED_DATE, deleted: 0, name, group, ...(equipment ? { equipment } : {}) };
}

/**
 * Carga los ejercicios típicos y las combinaciones de siempre la primera vez que se abre la app.
 * No duplica ejercicios que ya existan con el mismo nombre, ni con otro que la app reconozca (ese se ofrece
 * renombrar: ver nameSuggestions), y no vuelve a cargar nada que se haya borrado.
 */
export async function ensureDefaults(): Promise<void> {
  await db.transaction('rw', [db.exercises, db.combos, db.meta], async () => {
    if ((await getMeta('seed:exercises')) !== SEED_VERSION) {
      const existing = await db.exercises.toArray();
      const names = new Set(existing.map((e) => normalize(e.name)));
      const ids = new Set(existing.map((e) => e.id));
      const known = new Set(existing.filter((e) => alive(e) && !e.nameChecked).map((e) => betterName(e)?.id));
      const missing = CATALOG.filter((c) => !ids.has(c.id) && !known.has(c.id) && !names.has(normalize(c.name)));
      await db.exercises.bulkAdd(missing.map(seedExercise));
      await setMeta('seed:exercises', SEED_VERSION);
    }
    if ((await getMeta('seed:combos')) !== COMBOS_VERSION) {
      const existing = await db.combos.toArray();
      const t = SEED_DATE;
      for (const [i, groups] of DEFAULT_COMBOS.entries()) {
        const id = seedId(groups.join(' '));
        if (existing.some((c) => c.id === id || sameGroups(c.groups, groups))) continue;
        await db.combos.add({ id, createdAt: t, updatedAt: t, deleted: 0, groups: sortGroups(groups), order: i });
      }
      await setMeta('seed:combos', COMBOS_VERSION);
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

/**
 * Guarda una serie. `order` es su renglón en la tabla (1, 2, 3…); sin él va después de la última.
 * Si ese renglón ya tiene una serie (dos toques seguidos), no se guarda otra.
 * Con `timed`, `reps` son segundos.
 */
export async function addSet(
  workout: Workout,
  exerciseId: string,
  weight: number,
  reps: number,
  order?: number,
  timed = false,
): Promise<WorkoutSet> {
  return db.transaction('rw', [db.sets, db.exercises], async () => {
    const sameExercise = (await setsForWorkout(workout.id)).filter((s) => s.exerciseId === exerciseId);
    const taken = sameExercise.find((s) => s.order === order);
    if (taken) return taken;
    const exercise = await db.exercises.get(exerciseId);
    const unit = exercise ? unitFor(exercise) : 'kg';
    const set: WorkoutSet = {
      ...base(),
      workoutId: workout.id,
      exerciseId,
      date: workout.date,
      order: order ?? sameExercise.reduce((max, s) => Math.max(max, s.order), 0) + 1,
      weight,
      unit,
      reps,
      ...(timed ? { timed: 1 as const } : {}),
      ...(unit === 'ladrillos' ? plateOf(exercise) : {}),
      ...(exercise && choosesLoad(exercise) ? loadFields(exercise, loadFor(exercise)) : {}),
    };
    await db.sets.add(set);
    return set;
  });
}

/** Cambia una serie ya cargada. La unidad solo se toca si se pasa. */
export async function updateSet(id: string, weight: number, reps: number, unit?: Unit): Promise<void> {
  await db.sets.update(id, { weight, reps, ...(unit ? { unit } : {}), updatedAt: now() });
}

function plateOf(exercise?: Exercise): Pick<WorkoutSet, 'plateWeight' | 'plateUnit'> {
  if (!exercise?.plateWeight) return {};
  return { plateWeight: exercise.plateWeight, plateUnit: exercise.plateUnit ?? 'kg' };
}

/** Lo que guarda una serie con barra o discos: cómo se anotó y, si fue un lado, cuánto pesa la barra. */
function loadFields(e: Exercise, load: Load): Pick<WorkoutSet, 'load' | 'barWeight' | 'barUnit'> {
  if (load === 'total' || !e.barWeight) return { load };
  return { load, barWeight: e.barWeight, barUnit: e.barUnit ?? 'kg' };
}

/** Corrige series que se anotaron por lado y eran el total, o al revés, sin tocar los números. */
export async function convertLoad(exerciseId: string, load: Load): Promise<void> {
  const t = now();
  await db.transaction('rw', [db.sets, db.exercises], async () => {
    const exercise = await db.exercises.get(exerciseId);
    if (!exercise) return;
    const fields = { barWeight: undefined, barUnit: undefined, ...loadFields(exercise, load) };
    for (const s of await setsForExercise(exerciseId)) {
      if (loadOf(s, exercise) !== load) await db.sets.update(s.id, { ...fields, updatedAt: t });
    }
  });
}

/** Pone el peso de la barra en las series por lado que no lo tienen o, con `all`, en todas las que son por lado. */
export async function applyBar(exerciseId: string, all = false): Promise<void> {
  const t = now();
  await db.transaction('rw', [db.sets, db.exercises], async () => {
    const exercise = await db.exercises.get(exerciseId);
    if (!exercise?.barWeight) return;
    for (const s of await setsForExercise(exerciseId)) {
      if (loadOf(s, exercise) !== 'lado' || (s.barWeight && !all)) continue;
      await db.sets.update(s.id, { ...loadFields(exercise, 'lado'), updatedAt: t });
    }
  });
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

/** Corrige series que se anotaron como repeticiones y eran segundos, o al revés, sin tocar los números. */
export async function convertTimed(exerciseId: string, timed: boolean): Promise<void> {
  const t = now();
  await db.transaction('rw', db.sets, async () => {
    for (const s of await setsForExercise(exerciseId)) {
      if (!!s.timed !== timed) await db.sets.update(s.id, { timed: timed ? 1 : undefined, updatedAt: t });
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

/** Marca la serie como borrada. Las demás no se renumeran: cada una sigue en su renglón. */
export async function deleteSet(id: string): Promise<void> {
  await db.sets.update(id, { deleted: 1, updatedAt: now() });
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
