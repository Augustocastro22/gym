// Forma de los datos. Todos los registros llevan id único, fechas de creación y
// modificación, y una marca de borrado en vez de eliminarse (ver IDEA.md).

export type MuscleGroup = 'pecho' | 'triceps' | 'biceps' | 'espalda' | 'piernas' | 'hombros' | 'otro';

export const MUSCLE_GROUPS: { id: MuscleGroup; label: string }[] = [
  { id: 'pecho', label: 'Pecho' },
  { id: 'triceps', label: 'Tríceps' },
  { id: 'biceps', label: 'Bíceps' },
  { id: 'espalda', label: 'Espalda' },
  { id: 'piernas', label: 'Piernas' },
  { id: 'hombros', label: 'Hombros' },
  { id: 'otro', label: 'Otro' },
];

export type DayType = 'pecho-triceps' | 'biceps-espalda' | 'piernas-hombros' | 'otro';

export const DAY_TYPES: { id: DayType; label: string; groups: MuscleGroup[] }[] = [
  { id: 'pecho-triceps', label: 'Pecho y tríceps', groups: ['pecho', 'triceps'] },
  { id: 'biceps-espalda', label: 'Bíceps y espalda', groups: ['biceps', 'espalda'] },
  { id: 'piernas-hombros', label: 'Piernas y hombros', groups: ['piernas', 'hombros'] },
  { id: 'otro', label: 'Otro', groups: [] },
];

export function dayTypeLabel(id: DayType): string {
  return DAY_TYPES.find((d) => d.id === id)?.label ?? 'Entrenamiento';
}

export function groupLabel(id: MuscleGroup): string {
  return MUSCLE_GROUPS.find((g) => g.id === id)?.label ?? id;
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
}

export interface Workout extends Base {
  date: string; // 'YYYY-MM-DD' local
  dayType: DayType;
  note: string;
}

export interface WorkoutSet extends Base {
  workoutId: string;
  exerciseId: string;
  date: string; // copia de la fecha del entrenamiento, para buscar historial por ejercicio
  order: number; // 1, 2, 3...
  weight: number; // kg; en mancuernas, el peso de una
  reps: number;
}

export interface WeekGoal extends Base {
  weekStart: string; // lunes, 'YYYY-MM-DD'
  days: number;
}

export interface Backup {
  app: 'gym-tracker';
  version: 1;
  exportedAt: string;
  exercises: Exercise[];
  workouts: Workout[];
  sets: WorkoutSet[];
  weekGoals: WeekGoal[];
}
