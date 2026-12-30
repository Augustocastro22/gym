// Con qué se hace cada ejercicio, y en qué se anota: kilos, libras, cantidad de ladrillos o solo repeticiones.

import type { Exercise } from './types';

export type Equipment = 'mancuernas' | 'barra' | 'ladrillos' | 'discos' | 'sinpeso';
/** Las series guardadas sin unidad son de antes de los ladrillos: están en kg. */
export type Unit = 'kg' | 'lb' | 'ladrillos';
/** En qué está escrito el peso en los discos, las mancuernas o la máquina. */
export type WeightUnit = Exclude<Unit, 'ladrillos'>;

export const KG_PER_LB = 0.45359237;

export const EQUIPMENT: { id: Equipment; label: string; hint: string }[] = [
  { id: 'mancuernas', label: 'Mancuernas', hint: 'Peso de una' },
  { id: 'barra', label: 'Barra', hint: 'Peso en kg o lb' },
  { id: 'ladrillos', label: 'Ladrillos', hint: 'Cantidad de ladrillos' },
  { id: 'discos', label: 'Discos', hint: 'Peso en kg o lb' },
  { id: 'sinpeso', label: 'Sin peso', hint: 'Solo repeticiones' },
];

/** Nombres de ejercicios de movilidad, en minúsculas y sin tildes. */
export const MOBILITY = /movilidad|estiramiento|elongacion|angelito|90\/90|^(cadera|rodilla|tobillo|muneca)s?$/;

// En orden: "Tríceps en polea con barra" es de ladrillos aunque diga barra.
const RULES: [RegExp, Equipment][] = [
  [MOBILITY, 'sinpeso'],
  [/prensa|hack|disco/, 'discos'],
  [/polea|maquina|peck|jalon|face pull|sillon|camilla/, 'ladrillos'],
  [/barra/, 'barra'],
  [/mancuerna|arnold|vuelo|pajaro|martillo|concentrado|alternad|patada|bulgara|estocada|encogimiento/, 'mancuernas'],
  [/plancha/, 'sinpeso'],
];

/** Lo más probable según el nombre. Si no se reconoce, barra. */
export function guessEquipment(name: string): Equipment {
  const text = name
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/-/g, ' ');
  return RULES.find(([re]) => re.test(text))?.[1] ?? 'barra';
}

/** Lo que eligió la persona o, si no lo cambió, lo que corresponde al nombre (el original, en los que trae la app). */
export function equipmentOf(e: Pick<Exercise, 'id' | 'name' | 'equipment'>): Equipment {
  return e.equipment ?? guessEquipment(e.id.startsWith('seed-') ? e.id : e.name);
}

/** Se anotan solo las repeticiones. Sus series se guardan con peso 0. */
export function isRepsOnly(e: Pick<Exercise, 'id' | 'name' | 'equipment'>): boolean {
  return equipmentOf(e) === 'sinpeso';
}

/** En qué se anotan las series nuevas de un ejercicio. */
export function unitFor(e: Pick<Exercise, 'id' | 'name' | 'equipment' | 'weightUnit'>): Unit {
  return equipmentOf(e) === 'ladrillos' ? 'ladrillos' : (e.weightUnit ?? 'kg');
}

export function unitOf(set: { unit?: Unit }): Unit {
  return set.unit ?? 'kg';
}

export function toKg(weight: number, unit: WeightUnit): number {
  return unit === 'lb' ? weight * KG_PER_LB : weight;
}

/** Los kilos de una serie, o null si son ladrillos y no se sabe cuánto pesa cada uno. */
export function kgOf(set: { weight: number; unit?: Unit; plateWeight?: number; plateUnit?: WeightUnit }): number | null {
  const unit = unitOf(set);
  if (unit !== 'ladrillos') return toKg(set.weight, unit);
  return set.plateWeight ? set.weight * toKg(set.plateWeight, set.plateUnit ?? 'kg') : null;
}
