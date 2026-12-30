// Con qué se hace cada ejercicio, y en qué se anota: kilos o cantidad de ladrillos.

import type { Exercise } from './types';

export type Equipment = 'mancuernas' | 'barra' | 'ladrillos' | 'discos';
/** Las series guardadas sin unidad son de antes de los ladrillos: están en kg. */
export type Unit = 'kg' | 'ladrillos';

export const EQUIPMENT: { id: Equipment; label: string; hint: string }[] = [
  { id: 'mancuernas', label: 'Mancuernas', hint: 'Peso de una, en kg' },
  { id: 'barra', label: 'Barra', hint: 'Peso en kg' },
  { id: 'ladrillos', label: 'Ladrillos', hint: 'Cantidad de ladrillos' },
  { id: 'discos', label: 'Discos', hint: 'Peso en kg' },
];

// En orden: "Tríceps en polea con barra" es de ladrillos aunque diga barra.
const RULES: [RegExp, Equipment][] = [
  [/prensa|hack|disco/, 'discos'],
  [/polea|maquina|peck|jalon|face pull|sillon|camilla/, 'ladrillos'],
  [/barra/, 'barra'],
  [/mancuerna|arnold|vuelo|pajaro|martillo|concentrado|alternad|patada|bulgara|estocada|encogimiento/, 'mancuernas'],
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

export function unitFor(equipment: Equipment): Unit {
  return equipment === 'ladrillos' ? 'ladrillos' : 'kg';
}

export function unitOf(set: { unit?: Unit }): Unit {
  return set.unit ?? 'kg';
}
