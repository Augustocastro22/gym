// Forma de los datos. Todos los registros llevan id único, fechas de creación y
// modificación, y una marca de borrado en vez de eliminarse (ver IDEA.md).

import type { Equipment, Load, Unit, WeightUnit } from './equipment';

export type MuscleGroup =
  | 'pecho'
  | 'espalda'
  | 'hombros'
  | 'biceps'
  | 'triceps'
  | 'piernas'
  | 'abdominales'
  | 'movilidad'
  | 'otro';

export const MUSCLE_GROUPS: { id: MuscleGroup; label: string }[] = [
  { id: 'pecho', label: 'Pecho' },
  { id: 'espalda', label: 'Espalda' },
  { id: 'hombros', label: 'Hombros' },
  { id: 'biceps', label: 'Bíceps' },
  { id: 'triceps', label: 'Tríceps' },
  { id: 'piernas', label: 'Piernas' },
  { id: 'abdominales', label: 'Abdominales' },
  { id: 'movilidad', label: 'Movilidad' },
  { id: 'otro', label: 'Otro' },
];

/** Grupos que se pueden elegir para un día (todos menos "Otro"). */
export const TRAINABLE_GROUPS = MUSCLE_GROUPS.filter((g) => g.id !== 'otro');

export function groupLabel(id: MuscleGroup): string {
  return MUSCLE_GROUPS.find((g) => g.id === id)?.label ?? id;
}

/** Ordena los grupos siempre igual, para que "tríceps + pecho" y "pecho + tríceps" sean lo mismo. */
export function sortGroups(groups: MuscleGroup[]): MuscleGroup[] {
  const index = (g: MuscleGroup) => MUSCLE_GROUPS.findIndex((m) => m.id === g);
  return [...new Set(groups)].sort((a, b) => index(a) - index(b));
}

/** "Pecho y tríceps", "Pecho, hombros y tríceps". */
export function groupsLabel(groups: MuscleGroup[]): string {
  const labels = sortGroups(groups).map((g, i) => (i === 0 ? groupLabel(g) : groupLabel(g).toLocaleLowerCase('es')));
  if (labels.length === 0) return 'Entrenamiento';
  if (labels.length === 1) return labels[0];
  return `${labels.slice(0, -1).join(', ')} y ${labels[labels.length - 1]}`;
}

export function sameGroups(a: MuscleGroup[], b: MuscleGroup[]): boolean {
  const x = sortGroups(a);
  const y = sortGroups(b);
  return x.length === y.length && x.every((g, i) => g === y[i]);
}

export interface Base {
  id: string;
  createdAt: string; // ISO
  updatedAt: string; // ISO
  deleted: 0 | 1;
}

export interface Exercise extends Base {
  name: string;
  group: MuscleGroup;
  equipment?: Equipment; // si falta, sale del nombre: usar equipmentOf()
  measure?: 'reps' | 'tiempo'; // qué se cuenta, si la persona lo eligió: usar isTimed()
  weightUnit?: WeightUnit; // en qué se anota el peso; si falta, kg: usar unitFor()
  stack?: 'ladrillos' | 'peso'; // en los de ladrillos, si se anota la cantidad (si falta) o el peso que marca la máquina: usar unitFor()
  plateWeight?: number; // cuánto pesa cada ladrillo de la máquina, si se sabe
  plateUnit?: WeightUnit; // unidad de plateWeight; si falta, kg
  load?: Load; // con barra o discos, si se anota un lado o el total: usar loadFor()
  barWeight?: number; // cuánto pesa la barra (o la máquina vacía), si se sabe; se suma cuando se anota un lado
  barUnit?: WeightUnit; // unidad de barWeight; si falta, kg
  aliases?: string[]; // otros nombres aprendidos en la app; los que ya se conocen están en defaults.ts: usar otherNames()
  photoId?: string; // foto propia (tabla photos en el celular, Storage en la nube)
  mergedInto?: string; // se unió con otro ejercicio: el id del que quedó
  nameChecked?: 1; // la persona dijo que su nombre está bien así: no volver a sugerir
}

export interface Workout extends Base {
  date: string; // 'YYYY-MM-DD' local
  groups: MuscleGroup[]; // músculos que se entrenan ese día
  note: string;
  routineId?: string; // rutina con la que se empezó, si hubo
  supersets?: string[][]; // ejercicios que se hacen intercalados, por id
  swaps?: Record<string, string>; // ejercicios cambiados por otro solo ese día (id -> id): usar planToday()
  removedRows?: Record<string, number[]>; // series que se sacaron con la cruz: por ejercicio, qué renglones (desde 0)
  skipped?: string[]; // ejercicios de la rutina que ese día no se hacen
}

export interface WorkoutSet extends Base {
  workoutId: string;
  exerciseId: string;
  date: string; // copia de la fecha del entrenamiento, para buscar historial por ejercicio
  order: number; // 1, 2, 3...
  weight: number; // kg o lb (en mancuernas, el peso de una) o cantidad de ladrillos, según unit. Para comparar: kgOf()
  unit?: Unit; // si falta, kg: usar unitOf()
  plateWeight?: number; // cuánto pesaba cada ladrillo ese día: si cambia en el ejercicio, el historial no se toca
  plateUnit?: WeightUnit;
  load?: Load; // si weight es un lado o el total: usar loadOf(), porque en las series viejas falta
  barWeight?: number; // cuánto pesaba la barra ese día
  barUnit?: WeightUnit;
  reps: number; // repeticiones, o segundos si es por tiempo
  timed?: 1; // la serie se hizo por tiempo
}

export interface WeekGoal extends Base {
  weekStart: string; // lunes, 'YYYY-MM-DD'
  days: number;
}

/** Combinación de músculos guardada para empezar rápido (por ejemplo, pecho y tríceps). */
export interface Combo extends Base {
  groups: MuscleGroup[];
  order: number;
}

/** Un ejercicio de una rutina, con su objetivo. */
export interface RoutineItem {
  exerciseId: string;
  sets: number | null; // series objetivo
  reps: string; // repeticiones objetivo: "10", "12-10-8-6", "8 a 10", o un tiempo: "30 seg"; vacío si no hay
}

/** Un día de una rutina: ejercicios con series × repeticiones objetivo, en orden. */
export interface Routine extends Base {
  name: string;
  groups: MuscleGroup[];
  items: RoutineItem[];
  order: number;
  planId?: string; // el mismo en todos los días de una rutina; si falta, usar groupPlans()
  sharedKey?: string; // solo si vino de un enlace: la misma en todas las copias (ver shareKey en db.ts)
}

/** Versión 1: los entrenamientos tenían un tipo de día fijo en vez de grupos. */
export const LEGACY_DAY_TYPES: Record<string, MuscleGroup[]> = {
  'pecho-triceps': ['pecho', 'triceps'],
  'biceps-espalda': ['espalda', 'biceps'],
  'piernas-hombros': ['hombros', 'piernas'],
  otro: [],
};
