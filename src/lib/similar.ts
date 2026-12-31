// Ejercicios parecidos: del mismo músculo y con el mismo movimiento. Para cambiar uno si la máquina está ocupada.

import { catalogOf } from '../data/defaults';
import type { Exercise } from '../data/types';

// En orden: "Curl femoral" es de isquios aunque diga curl. Solo se comparan los del mismo músculo.
const MOVEMENTS: [RegExp, string][] = [
  [/plancha|bird dog/, 'plancha'],
  [/gemelo|pantorrilla/, 'gemelos'],
  [/gluteo|hip thrust|abductor/, 'gluteos'],
  [/aductor/, 'aductores'],
  [/cuadriceps/, 'cuadriceps'],
  [/isquio|femoral|peso muerto/, 'isquios'],
  [/sentadilla|prensa|hack|estocada|zancada|bulgara|subida/, 'sentadilla'],
  [/menton|encogimiento|trapecio/, 'trapecio'],
  [/remo|serrucho|australiana/, 'remo'],
  [/jalon|dorsalera|dominada|pullover/, 'jalon'],
  [/apertura|cruce|pe[ck]+ deck|mariposa/, 'apertura'],
  [/pajaro|posterior|face pull/, 'posterior'],
  [/(vuelo|elevacion)\S* lateral/, 'lateral'],
  [/(vuelo|elevacion)\S* frontal/, 'frontal'],
  [/frances|triceps|extension|copa|patada/, 'extension'],
  [/press|fondos/, 'press'],
  [/curl|biceps|martillo/, 'curl'],
  [/espinal|lumbar/, 'espinales'],
  [/crunch|abdominal|bisagra|giros|talon|elevacion de piernas|lenador/, 'abdominal'],
];

export function movementOf(e: Pick<Exercise, 'id' | 'name'>): string | undefined {
  const name = (catalogOf(e)?.name ?? e.name)
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return MOVEMENTS.find(([re]) => re.test(name))?.[1];
}

export function isSimilar(a: Pick<Exercise, 'id' | 'name' | 'group'>, b: Pick<Exercise, 'id' | 'name' | 'group'>): boolean {
  const movement = movementOf(a);
  return a.id !== b.id && a.group === b.group && movement !== undefined && movement === movementOf(b);
}
