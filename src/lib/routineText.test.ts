import { describe, expect, it } from 'vitest';
import { CATALOG } from '../data/defaults';
import { guessGroup, matchExercise } from './matchExercise';
import { firstReps, isHeader, parseLine, parseRoutineText, joinPages } from './routineText';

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
    // por tiempo
    ['Plancha 3x30 seg', 'Plancha', 3, '30 seg'],
    ['Plancha 3x30seg', 'Plancha', 3, '30 seg'],
    ['Plancha 3 x 30s', 'Plancha', 3, '30 s'],
    ['Plancha 3x1min', 'Plancha', 3, '1 min'],
    ['Plancha 3x1:30', 'Plancha', 3, '1:30'],
    ['Plancha 3x30-45-60 seg', 'Plancha', 3, '30-45-60 seg'],
    ['Plancha 3 series de 45 segundos', 'Plancha', 3, '45 segundos'],
    ['Plancha x 40 seg', 'Plancha', null, '40 seg'],
    ['Plancha 1 minuto', 'Plancha', null, '1 minuto'],
    ['Bici fija 10 min', 'Bici fija', null, '10 min'],
    // el descanso no es un tiempo del ejercicio
    ['Press banca 4x10 90 seg', 'Press banca 90 seg', 4, '10'],
    ['Press banca 3 series 90 seg descanso', 'Press banca seg descanso', 3, '90'],
    ['Prensa 4 12 90 seg', 'Prensa', 4, '12'],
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
  const all = CATALOG;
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
    ['Patada de burro en máquina', 'Patada de glúteo en máquina'],
    ['Ejercicio raro', null],
  ];
  for (const [name, expected] of cases) {
    it(name, () => {
      expect(matchExercise(name, all)?.name ?? null).toBe(expected);
    });
  }

  // Renglones de rutinas reales (30/12/2026).
  const real: [string, string][] = [
    ['Banco plano con barra', 'Press banca con barra'],
    ['Press inclinado con manc', 'Press inclinado con mancuernas'],
    ['Inclinado Hammer', 'Press inclinado Hammer'],
    ['Aperturas en declinado', 'Aperturas declinadas con mancuernas'],
    ['Curl con barra W', 'Curl con barra Z'],
    ['Curl con soga polea', 'Curl martillo en polea con soga'],
    ['Curl alternado con manc', 'Curl alternado con mancuernas'],
    ['Abd bisagra', 'Abdominales bisagra'],
    ['Twist', 'Giros rusos con disco'],
    ['Sentadilla con barra', 'Sentadilla con barra'],
    ['Prensa', 'Prensa'],
    ['Sillón de cuádriceps', 'Sillón de cuádriceps'],
    ['Peso muerto con barra', 'Peso muerto'],
    ['Camilla de Isquios', 'Camilla de isquiotibiales'],
    ['Curl femoral', 'Curl femoral sentado'],
    ['Máquina de coser', 'Gemelos sentado'],
    ['Abd colgados', 'Elevación de piernas colgado'],
    ['Plancha', 'Plancha'],
    ['Dorsalera al pecho', 'Jalón al pecho'],
    ['Depresiones en polea', 'Pullover en polea'],
    ['Remo Hammer prono', 'Remo Hammer'],
    ['Doble serrucho 30°', 'Remo con mancuernas en banco inclinado'],
    ['Extensión con barra', 'Tríceps en polea con barra'],
    ['Press francés con W', 'Press francés'],
    ['Ext con soga tras nuca', 'Tríceps en polea tras nuca'],
    ['Abd cortos', 'Abdominales cortos'],
    ['Espinales', 'Espinales'],
    ['Press frontal con manc', 'Press de hombros con mancuernas'],
    ['Vuelo frontal alternado', 'Vuelos frontales'],
    ['Vuelos laterales', 'Vuelos laterales'],
    ['Vuelo lateral con rotación', 'Vuelos laterales con rotación'],
    ['Posteriores con soga', 'Face pull'],
    ['Remo al mentón', 'Remo al mentón'],
    ['Abd acordeón', 'Abdominales acordeón'],
    ['Toque de talón', 'Toque de talones'],
    ['PLANCHA VENTRAL', 'Plancha'],
    ['ABDOMINAL A 1 PIERNA', 'Abdominales a una pierna'],
    ['BIRD DOG', 'Bird dog'],
    ['DOMINADAS AUSTRALIANAS', 'Dominadas australianas'],
    ['BOX SQUAT', 'Sentadilla al cajón'],
    ['PRESS INCLINADO CON MANCUERNAS', 'Press inclinado con mancuernas'],
    ['CAMILLA DE FEMORALES', 'Camilla de isquiotibiales'],
    ['VUELOS LATERALES CON MANCUERNAS', 'Vuelos laterales'],
    ['GLúTEO EN MáQUINA', 'Patada de glúteo en máquina'],
    // Otros nombres comunes
    ['Elevaciones laterales', 'Vuelos laterales'],
    ['Mariposa', 'Peck deck'],
    ['Polea al pecho', 'Jalón al pecho'],
    ['Zancadas con manc', 'Estocadas con mancuernas'],
    ['Remo Gironda', 'Remo en polea baja'],
    ['Rompecráneos', 'Press francés'],
    ['Pantorrillas en máquina', 'Gemelos en máquina'],
    ['Alternado banco inclinado', 'Curl alternado en banco inclinado'],
    ['Remmo Hammer', 'Remo Hammer'],
  ];
  for (const [name, expected] of real) {
    it(`rutina real: ${name}`, () => {
      expect(matchExercise(name, all)?.name).toBe(expected);
    });
  }

  it('la movilidad no se confunde con un ejercicio', () => {
    for (const name of ['Angelito boca arriba', 'Cadera 90/90', 'Rodilla']) expect(matchExercise(name, all)).toBeNull();
  });

  it('lo que enseñó la persona gana sobre lo que trae la app', () => {
    const mine = all.map((e) => (e.name === 'Camilla de isquiotibiales' ? { ...e, aliases: ['Curl femoral'] } : e));
    expect(matchExercise('curl femoral', mine)?.name).toBe('Camilla de isquiotibiales');
  });

  it('adivina el grupo de un ejercicio nuevo', () => {
    expect(guessGroup('Curl araña')).toBe('biceps');
    expect(guessGroup('Remo bajo unilateral')).toBe('espalda');
    expect(guessGroup('Press de pecho declinado')).toBe('pecho');
    expect(guessGroup('Elevaciones laterales en polea')).toBe('hombros');
    expect(guessGroup('Algo', 'piernas')).toBe('piernas');
  });
});

describe('varias fotos', () => {
  const names = (pages: string[], separate?: boolean) =>
    parseRoutineText(joinPages(pages, separate)).map((r) => [r.name, ...r.items.map((i) => `${i.name} ${i.sets}x${i.reps}`)]);

  it('capturas de una pantalla larga: lo que se superpone queda una sola vez', () => {
    expect(names(['Rodilla 2x10\nPlancha 3x30 seg\nBird dog 3 series', 'Plancha 3x30 seg\nBird dog 3x10-10\nBox squat 4x12'])).toEqual([
      ['', 'Rodilla 2x10', 'Plancha 3x30 seg', 'Bird dog 3x10-10', 'Box squat 4x12'],
    ]);
  });

  it('un ejercicio repetido a propósito no se pierde', () => {
    expect(names(['Prensa 4x12\nPlancha 3x30', 'Remo 4x10\nPlancha 3x30'])).toEqual([
      ['', 'Prensa 4x12', 'Plancha 3x30', 'Remo 4x10', 'Plancha 3x30'],
    ]);
  });

  it('con el título del día en cada foto, las separa; si es el mismo, las junta', () => {
    expect(names(['Día 1\nPrensa 4x12', 'Día 1\nRemo 4x10', 'Día 2\nFondos 3x8'])).toEqual([
      ['Día 1', 'Prensa 4x12', 'Remo 4x10'],
      ['Día 2', 'Fondos 3x8'],
    ]);
  });

  it('sin títulos se puede pedir que cada una sea un día', () => {
    expect(names(['Prensa 4x12', 'Remo 4x10'], true)).toEqual([
      ['Día 1', 'Prensa 4x12'],
      ['Día 2', 'Remo 4x10'],
    ]);
  });
});
