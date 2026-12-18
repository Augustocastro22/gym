import { describe, expect, it } from 'vitest';
import { DEFAULT_EXERCISES } from '../data/defaults';
import type { MuscleGroup } from '../data/types';
import { guessGroup, matchExercise } from './matchExercise';
import { firstReps, isHeader, parseLine, parseRoutineText } from './routineText';

describe('renglones de rutina', () => {
  const cases: [string, string, number | null, string][] = [
    ['Press banca 4x10', 'Press banca', 4, '10'],
    ['- Press banca 4 x 10', 'Press banca', 4, '10'],
    ['1. Curl alternado 3x12', 'Curl alternado', 3, '12'],
    ['2) Vuelos laterales 3 X 15', 'Vuelos laterales', 3, '15'],
    ['4x12 Remo con barra', 'Remo con barra', 4, '12'],
    ['Remo con barra 4x12-10-8-6', 'Remo con barra', 4, '12-10-8-6'],
    ['Press militar 4 x 12/10/8/6', 'Press militar', 4, '12-10-8-6'],
    ['Sentadilla 4 x 8 a 10', 'Sentadilla', 4, '8 a 10'],
    ['Jalón al pecho 4x(12-10-8)', 'Jalón al pecho', 4, '12-10-8'],
    ['Curl martillo 3 series de 12', 'Curl martillo', 3, '12'],
    ['Prensa 4 series x 15 reps', 'Prensa', 4, '15'],
    ['Peck deck 3×15', 'Peck deck', 3, '15'],
    ['Crunch en polea x 20', 'Crunch en polea', null, '20'],
    ['Gemelos 20 reps', 'Gemelos', null, '20'],
    ['Aperturas con mancuernas', 'Aperturas con mancuernas', null, ''],
    // errores típicos de la lectura de fotos
    ['Press banca 4x1O', 'Press banca', 4, '10'],
    ['Curl alternado 3xl2', 'Curl alternado', 3, '12'],
    ['Tríceps polea 4 x 1O-8', 'Tríceps polea', 4, '10-8'],
  ];
  for (const [line, name, sets, reps] of cases) {
    it(line, () => {
      expect(parseLine(line)).toMatchObject({ name, sets, reps });
    });
  }

  it('ignora renglones sin texto útil', () => {
    expect(parseLine('4x10')).toBeNull();
    expect(parseLine('---')).toBeNull();
    expect(parseLine('  ')).toBeNull();
  });
});

describe('títulos de día', () => {
  it('reconoce títulos', () => {
    for (const t of ['Día 1', 'DIA 2:', 'Lunes', 'Rutina A', 'Pecho y tríceps', 'ESPALDA + BICEPS:', '# Piernas']) {
      expect(isHeader(t), t).toBe(true);
    }
  });
  it('no confunde ejercicios con títulos', () => {
    for (const t of ['Press banca 4x10', 'Curl bíceps 3x12', 'Sentadilla']) {
      expect(isHeader(t), t).toBe(false);
    }
  });
});

describe('rutina completa', () => {
  it('separa por días y toma los músculos del título', () => {
    const text = `RUTINA
Día 1
Pecho y tríceps
- Press banca 4x10
- Press inclinado c/ manc 3x12
- Tríceps polea 4x12

Día 2: Espalda y bíceps
Jalón al pecho 4x12
Remo bajo 4x10
Curl alternado 3x12

basura OCR !!
`;
    const routines = parseRoutineText(text);
    expect(routines.map((r) => [r.name, r.groups, r.items.length])).toEqual([
      ['Día 1 - Pecho y tríceps', ['pecho', 'triceps'], 3],
      ['Día 2: Espalda y bíceps', ['espalda', 'biceps'], 4],
    ]);
    expect(routines[1].items[3]).toMatchObject({ name: 'basura OCR !!', sets: null });
  });

  it('sin títulos arma una sola rutina', () => {
    const routines = parseRoutineText('Sentadilla 4x10\nPrensa 4x12\n');
    expect(routines).toHaveLength(1);
    expect(routines[0]).toMatchObject({ name: '', groups: [] });
  });

  it('toma el primer número de repeticiones', () => {
    expect(firstReps('12-10-8')).toBe(12);
    expect(firstReps('8 a 10')).toBe(8);
    expect(firstReps('')).toBeNull();
  });
});

describe('reconocer el ejercicio', () => {
  const all = Object.entries(DEFAULT_EXERCISES).flatMap(([group, names]) =>
    names.map((name) => ({ id: name, name, group: group as MuscleGroup })),
  );
  const cases: [string, string | null][] = [
    ['Press banca', 'Press banca con barra'],
    ['press bca plano', 'Press banca con barra'],
    ['Press inclinado c/ manc', 'Press inclinado con mancuernas'],
    ['Curl alternado', 'Curl alternado con mancuernas'],
    ['curl alt', 'Curl alternado con mancuernas'],
    ['Vuelos laterales', 'Vuelos laterales'],
    ['Vuelo lateral', 'Vuelos laterales'],
    ['Tríceps polea soga', 'Tríceps en polea con soga'],
    ['Jalón al pecho', 'Jalón al pecho'],
    ['Sentadilla', 'Sentadilla con barra'],
    ['Prcss militar', 'Press militar con barra'],
    ['Camilla isquios', 'Camilla de isquiotibiales'],
    ['Patada de burro en máquina', null],
    ['Ejercicio raro', null],
  ];
  for (const [name, expected] of cases) {
    it(name, () => {
      expect(matchExercise(name, all)?.name ?? null).toBe(expected);
    });
  }

  it('adivina el grupo de un ejercicio nuevo', () => {
    expect(guessGroup('Curl araña')).toBe('biceps');
    expect(guessGroup('Remo bajo unilateral')).toBe('espalda');
    expect(guessGroup('Press de pecho declinado')).toBe('pecho');
    expect(guessGroup('Elevaciones laterales en polea')).toBe('hombros');
    expect(guessGroup('Algo', 'piernas')).toBe('piernas');
  });
});
