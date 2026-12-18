// Única parte de la app que lee y guarda datos. Hoy guarda en el celular (IndexedDB);
// para pasar a la nube se cambia este archivo y el resto de la app sigue igual.

import Dexie, { type Table } from 'dexie';
import { newId, now } from '../lib/ids';
import type { Backup, Base, DayType, Exercise, MuscleGroup, WeekGoal, Workout, WorkoutSet } from './types';

interface Meta {
  key: string;
  value: string;
}

class GymDB extends Dexie {
  exercises!: Table<Exercise, string>;
  workouts!: Table<Workout, string>;
  sets!: Table<WorkoutSet, string>;
  weekGoals!: Table<WeekGoal, string>;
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
  }
}

export const db = new GymDB();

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
export async function createExercise(name: string, group: MuscleGroup): Promise<Exercise> {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) throw new Error('El ejercicio necesita un nombre');
  const existing = (await listExercises()).find((e) => normalize(e.name) === normalize(clean));
  if (existing) return existing;
  const exercise: Exercise = { ...base(), name: clean, group };
  await db.exercises.add(exercise);
  return exercise;
}

export async function renameExercise(id: string, name: string): Promise<void> {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) return;
  await db.exercises.update(id, { name: clean, updatedAt: now() });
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
export async function startWorkout(date: string, dayType: DayType): Promise<Workout> {
  const existing = await workoutForDate(date);
  if (existing) return existing;
  const workout: Workout = { ...base(), date, dayType, note: '' };
  await db.workouts.add(workout);
  return workout;
}

export async function updateWorkout(id: string, changes: Partial<Pick<Workout, 'dayType' | 'note'>>): Promise<void> {
  await db.workouts.update(id, { ...changes, updatedAt: now() });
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
  const set: WorkoutSet = { ...base(), workoutId: workout.id, exerciseId, date: workout.date, order, weight, reps };
  await db.sets.add(set);
  return set;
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
  return list[0];
}

export async function setWeekGoal(weekStart: string, days: number): Promise<void> {
  const existing = await getWeekGoal(weekStart);
  if (existing) {
    await db.weekGoals.update(existing.id, { days, updatedAt: now() });
  } else {
    await db.weekGoals.add({ ...base(), weekStart, days });
  }
}

// ---------- Copia de seguridad ----------

export async function exportBackup(): Promise<Backup> {
  const [exercises, workouts, sets, weekGoals] = await Promise.all([
    db.exercises.toArray(),
    db.workouts.toArray(),
    db.sets.toArray(),
    db.weekGoals.toArray(),
  ]);
  return { app: 'gym-tracker', version: 1, exportedAt: now(), exercises, workouts, sets, weekGoals };
}

export interface ImportResult {
  added: number;
  updated: number;
  unchanged: number;
}

function isBackup(x: unknown): x is Backup {
  const b = x as Backup;
  return (
    !!b &&
    b.app === 'gym-tracker' &&
    b.version === 1 &&
    [b.exercises, b.workouts, b.sets, b.weekGoals].every(Array.isArray)
  );
}

/**
 * Suma una copia a lo que ya hay. Nada se pisa con algo más viejo: de cada registro
 * queda la versión modificada más recientemente.
 */
export async function importBackup(data: unknown): Promise<ImportResult> {
  if (!isBackup(data)) throw new Error('El archivo no es una copia de esta app');
  const result: ImportResult = { added: 0, updated: 0, unchanged: 0 };
  const pairs: [Table<Base, string>, Base[]][] = [
    [db.exercises as unknown as Table<Base, string>, data.exercises],
    [db.workouts as unknown as Table<Base, string>, data.workouts],
    [db.sets as unknown as Table<Base, string>, data.sets],
    [db.weekGoals as unknown as Table<Base, string>, data.weekGoals],
  ];
  await db.transaction('rw', [db.exercises, db.workouts, db.sets, db.weekGoals], async () => {
    for (const [table, records] of pairs) {
      for (const incoming of records) {
        if (!incoming || typeof incoming.id !== 'string') continue;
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

// ---------- Datos internos de la app (no se copian ni se suben) ----------

export async function getMeta(key: string): Promise<string | undefined> {
  return (await db.meta.get(key))?.value;
}

export async function setMeta(key: string, value: string): Promise<void> {
  await db.meta.put({ key, value });
}

export async function hasAnySets(): Promise<boolean> {
  return (await db.sets.filter(alive).limit(1).count()) > 0;
}
