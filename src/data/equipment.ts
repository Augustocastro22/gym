// Con qué se hace cada ejercicio, y en qué se anota: kilos, libras, cantidad de ladrillos o solo repeticiones.

import { guessTimed } from '../lib/duration';
import type { Exercise } from './types';

export type Equipment = 'mancuernas' | 'barra' | 'ladrillos' | 'discos' | 'sinpeso';
/** Las series guardadas sin unidad son de antes de los ladrillos: están en kg. */
export type Unit = 'kg' | 'lb' | 'ladrillos';
/** En qué está escrito el peso en los discos, las mancuernas o la máquina. */
export type WeightUnit = Exclude<Unit, 'ladrillos'>;

/** Con barra o discos: si el peso anotado es lo que se cargó de un lado o todo junto. */
export type Load = 'lado' | 'total';

export const KG_PER_LB = 0.45359237;

export const EQUIPMENT: { id: Equipment; label: string; hint: string }[] = [
  { id: 'mancuernas', label: 'Mancuernas', hint: 'Peso de una' },
  { id: 'barra', label: 'Barra', hint: 'Discos de un lado' },
  { id: 'ladrillos', label: 'Ladrillos', hint: 'Cantidad o peso' },
  { id: 'discos', label: 'Discos', hint: 'Un lado o total' },
  { id: 'sinpeso', label: 'Sin peso', hint: 'Repeticiones o tiempo' },
];

/** Nombres de ejercicios de movilidad, en minúsculas y sin tildes. */
export const MOBILITY = /movilidad|estiramiento|elongacion|angelito|90\/90|^(cadera|rodilla|tobillo|muneca)s?$/;

// En orden: "Tríceps en polea con barra" es de ladrillos aunque diga barra.
const RULES: [RegExp, Equipment][] = [
  [MOBILITY, 'sinpeso'],
  [/prensa|hack|disco/, 'discos'],
  [/polea|maquina|peck|jalon|face pull|sillon|camilla/, 'ladrillos'],
  [/barra/, 'barra'],
  [/granjero|farmer/, 'mancuernas'],
  [/mancuerna|arnold|vuelo|pajaro|martillo|concentrado|alternad|patada|bulgara|estocada|encogimiento/, 'mancuernas'],
  [/plancha/, 'sinpeso'],
];

const plain = (name: string) =>
  name
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/-/g, ' ');

/** Lo más probable según el nombre. Si no se reconoce, barra; o sin peso, si es por tiempo. */
export function guessEquipment(name: string): Equipment {
  const text = plain(name);
  return RULES.find(([re]) => re.test(text))?.[1] ?? (guessTimed(name) ? 'sinpeso' : 'barra');
}

/** Lo que eligió la persona o, si no lo cambió, lo que corresponde al nombre (el original, en los que trae la app). */
export function equipmentOf(e: Pick<Exercise, 'id' | 'name' | 'equipment'>): Equipment {
  return e.equipment ?? guessEquipment(e.id.startsWith('seed-') ? e.id : e.name);
}

/** Se anotan solo las repeticiones (o el tiempo). Sus series se guardan con peso 0. */
export function isRepsOnly(e: Pick<Exercise, 'id' | 'name' | 'equipment'>): boolean {
  return equipmentOf(e) === 'sinpeso';
}

/** En qué se anotan las series nuevas de un ejercicio. Los de ladrillos pueden ir por peso: no todos pesan lo mismo. */
export function unitFor(e: Pick<Exercise, 'id' | 'name' | 'equipment' | 'weightUnit' | 'stack'>): Unit {
  return equipmentOf(e) === 'ladrillos' && e.stack !== 'peso' ? 'ladrillos' : (e.weightUnit ?? 'kg');
}

export function unitOf(set: { unit?: Unit }): Unit {
  return set.unit ?? 'kg';
}

export function toKg(weight: number, unit: WeightUnit): number {
  return unit === 'lb' ? weight * KG_PER_LB : weight;
}

type LoadedExercise = Pick<Exercise, 'id' | 'name' | 'equipment' | 'load'>;

/** Solo con barra o discos se elige entre un lado y el total. */
export function choosesLoad(e: Pick<Exercise, 'id' | 'name' | 'equipment'>): boolean {
  return ['barra', 'discos'].includes(equipmentOf(e));
}

/**
 * Lo que vale si nadie eligió: con barra y en las máquinas que se cargan de los dos lados, un lado.
 * Los demás de discos usan uno solo (abdominales, vuelos con disco) o se cargan de una punta (barra T).
 */
function defaultLoad(e: Pick<Exercise, 'id' | 'name' | 'equipment'>): Load {
  const text = plain(e.id.startsWith('seed-') ? e.id : e.name);
  const equipment = equipmentOf(e);
  if (equipment === 'barra') return /dominada|australiana/.test(text) ? 'total' : 'lado';
  return equipment === 'discos' && /prensa|hack|hammer/.test(text) ? 'lado' : 'total';
}

/** Qué se anota en las series nuevas de un ejercicio. */
export function loadFor(e: LoadedExercise): Load {
  return choosesLoad(e) ? (e.load ?? defaultLoad(e)) : 'total';
}

/** Qué se anotó en una serie. Las de antes de poder elegir (30/12/2026) no lo dicen. */
export function loadOf(set: { load?: Load }, e: LoadedExercise): Load {
  return choosesLoad(e) ? (set.load ?? defaultLoad(e)) : 'total';
}

/** Las series con su `load` completo. Hace falta antes de sumarlas o compararlas: kgOf() no conoce el ejercicio. */
export function withLoads<T extends { load?: Load }>(sets: T[], e: LoadedExercise): T[] {
  return sets.map((s) => ({ ...s, load: loadOf(s, e) }));
}

/** Lo que hace falta de una serie para pasarla a kilos. */
export interface Weighed {
  weight: number;
  unit?: Unit;
  plateWeight?: number;
  plateUnit?: WeightUnit;
  load?: Load;
  barWeight?: number;
  barUnit?: WeightUnit;
}

/** Los kilos de la barra, si se anotó un lado y se sabe cuánto pesa. */
export function barKg(set: Omit<Weighed, 'weight'>): number {
  return set.load === 'lado' && set.barWeight ? toKg(set.barWeight, set.barUnit ?? 'kg') : 0;
}

/**
 * Los kilos de una serie, o null si son ladrillos y no se sabe cuánto pesa cada uno.
 * Si se anotó un lado, son los dos más la barra (si se sabe cuánto pesa).
 */
export function kgOf(set: Weighed): number | null {
  const unit = unitOf(set);
  if (unit !== 'ladrillos') return toKg(set.weight, unit) * (set.load === 'lado' ? 2 : 1) + barKg(set);
  return set.plateWeight ? set.weight * toKg(set.plateWeight, set.plateUnit ?? 'kg') : null;
}
