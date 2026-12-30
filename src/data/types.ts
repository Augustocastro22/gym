// Forma de los datos. Todos los registros llevan id único, fechas de creación y
// modificación, y una marca de borrado en vez de eliminarse (ver IDEA.md).

import type { Equipment, Unit, WeightUnit } from './equipment';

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
  weightUnit?: WeightUnit; // en qué se anota el peso; si falta, kg: usar unitFor()
  plateWeight?: number; // cuánto pesa cada ladrillo de la máquina, si se sabe
  plateUnit?: WeightUnit; // unidad de plateWeight; si falta, kg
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
  reps: number;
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
  reps: string; // repeticiones objetivo: "10", "12-10-8-6", "8 a 10"; vacío si no hay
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
