// Ejercicios y combinaciones que la app trae cargados de entrada.
// Tienen id fijo ('seed-...') para que, si algún día se usa la app en dos celulares
// con la nube, no aparezcan duplicados.
// Solo ejercicios con peso: los de peso corporal (dominadas, flexiones) no se usan.

import type { MuscleGroup } from './types';

export const DEFAULT_EXERCISES: Record<Exclude<MuscleGroup, 'otro'>, string[]> = {
  pecho: [
    'Press banca con barra',
    'Press banca inclinado con barra',
    'Press banca declinado con barra',
    'Press plano con mancuernas',
    'Press inclinado con mancuernas',
    'Aperturas con mancuernas',
    'Cruce de poleas',
    'Peck deck',
    'Press de pecho en máquina',
  ],
  espalda: [
    'Jalón al pecho',
    'Jalón al pecho agarre cerrado',
    'Remo con barra',
    'Remo con mancuerna',
    'Remo en polea baja',
    'Remo en máquina',
    'Pullover en polea',
    'Peso muerto',
  ],
  hombros: [
    'Press militar con barra',
    'Press de hombros con mancuernas',
    'Press Arnold',
    'Press de hombros en máquina',
    'Vuelos laterales',
    'Vuelos frontales',
    'Pájaros',
    'Remo al mentón',
    'Face pull',
    'Encogimientos con mancuernas',
  ],
  biceps: [
    'Curl con barra',
    'Curl con barra Z',
    'Curl alternado con mancuernas',
    'Curl martillo',
    'Curl concentrado',
    'Curl en banco Scott',
    'Curl en polea',
  ],
  triceps: [
    'Tríceps en polea con soga',
    'Tríceps en polea con barra',
    'Press francés',
    'Extensión de tríceps con mancuerna',
    'Patada de tríceps',
    'Press banca agarre cerrado',
  ],
  piernas: [
    'Sentadilla con barra',
    'Prensa',
    'Sentadilla hack',
    'Sillón de cuádriceps',
    'Camilla de isquiotibiales',
    'Peso muerto rumano',
    'Estocadas con mancuernas',
    'Sentadilla búlgara',
    'Hip thrust',
    'Gemelos en máquina',
    'Aductores en máquina',
    'Abductores en máquina',
  ],
  abdominales: ['Crunch en polea', 'Crunch en máquina', 'Giros rusos con disco'],
};

/** Las combinaciones que se usan hoy (ver IDEA.md). */
export const DEFAULT_COMBOS: MuscleGroup[][] = [
  ['pecho', 'triceps'],
  ['espalda', 'biceps'],
  ['hombros', 'piernas'],
];

export function seedId(text: string): string {
  const slug = text
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `seed-${slug}`;
}
