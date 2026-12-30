// Rutinas en tabla. El texto es el que devolvió el lector con una foto real (30/12/2026), con sus errores.
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../data/defaults';
import { matchExercise } from './matchExercise';
import { isSplitTable, parseLine, parseRoutineText } from './routineText';

const PHOTO = `DIA 1 PECHO-BICEPS
Ejercicio Series Repeticiones Descanso entre series
Banco plano con barra 4 12-12-10-10 120”
Press inclinado con manc 4 12 1
Inclinado Hammer 4 15-15-12-12 1120"
Aperturas en declinado 4 15/12 1
Curl con barra W 4 12-12-10-10 1
Curl con soga polea 4 15-15-12-12 1
Curl alternado con manc 4 10 1
Abd bisagra 4 20 1"
Twist 30
DIA 2 PIERNAS
Ejercicio Series Repeticiones Descanso entre series
Sentadilla con barra 4 12-12-10-10 120"
Prensa 4 15-12-12-10 1:20"
Sillón de cuádriceps 4 15 (negativas) 1 |
Peso muerto con barra 4 12-12-10-10 1' 20” |
Camilla de Isquios 4 12-10-10-8 1 |
Curl femoral 4 12 1 |
Máquina de coser 4 20 1 |
Abd colgados 4 20 1
Plancha 1 minuto
DIA 3 ESPALDA-TRICEPS
Ejercicio Series Repeticiones Coscanso entre sciias
Dorsalera al pecho 4 1515-12-12 1120”
Depresiones en polea 4 12-12-10-10 1 |
Remo Hammer prono 4 12 1120" |
Doble serrucho 30* 4 10 1 |
Extensión con barra 4 12-12-10-10 1 |
Press francés con W 4 12 1
Ext con soga tras nuca 4 15-15-12-12 1 |
Abd cortos 4 30 1
Espinales 20
DIA 4 HOMBROS
Ejercicio Series Repeticiones Descanso entre series
Press frontal con manc 4 12-12-10-10 1
Vuelo frontal alternado 4 12 1
Vuelos laterales 4 12-12-10-10 1
Vuelo lateral con rotación 3 10 1
Posteriores con soga 4 15-15-12-12 1
Remo al mentón 4 12-12-10-10 1120”
Abd acordeón 4 20 1
Toque de talón 30
`;

const short = (text: string) =>
  parseRoutineText(text).map((r) => [r.name, ...r.items.map((i) => `${i.name}: ${i.sets} x ${i.reps}`)]);

describe('rutina en tabla', () => {
  it('la app conoce todos los ejercicios de la foto', () => {
    const found = Object.fromEntries(
      parseRoutineText(PHOTO).flatMap((r) => r.items.map((i) => [i.name, matchExercise(i.name, CATALOG)?.name])),
    );
    expect(Object.keys(found)).toHaveLength(35);
    expect(Object.entries(found).filter(([, name]) => !name)).toEqual([]);
    expect(found).toMatchObject({
      'Press frontal con manc': 'Press de hombros con mancuernas',
      'Curl con barra W': 'Curl con barra Z',
      'Curl con soga polea': 'Curl martillo en polea con soga',
      'Vuelo lateral con rotación': 'Vuelos laterales con rotación',
    });
  });

  it('lee la foto real completa', () => {
    expect(short(PHOTO)).toEqual([
      [
        'DIA 1 PECHO-BICEPS',
        'Banco plano con barra: 4 x 12-12-10-10',
        'Press inclinado con manc: 4 x 12',
        'Inclinado Hammer: 4 x 15-15-12-12',
        'Aperturas en declinado: 4 x 15-12',
        'Curl con barra W: 4 x 12-12-10-10',
        'Curl con soga polea: 4 x 15-15-12-12',
        'Curl alternado con manc: 4 x 10',
        'Abd bisagra: 4 x 20',
        'Twist: 4 x 30', // comparte la celda de series con el de arriba
      ],
      [
        'DIA 2 PIERNAS',
        'Sentadilla con barra: 4 x 12-12-10-10',
        'Prensa: 4 x 15-12-12-10',
        'Sillón de cuádriceps: 4 x 15',
        'Peso muerto con barra: 4 x 12-12-10-10',
        'Camilla de Isquios: 4 x 12-10-10-8',
        'Curl femoral: 4 x 12',
        'Máquina de coser: 4 x 20',
        'Abd colgados: 4 x 20',
        'Plancha: 4 x 1 minuto',
      ],
      [
        'DIA 3 ESPALDA-TRICEPS',
        'Dorsalera al pecho: 4 x 15-15-12-12',
        'Depresiones en polea: 4 x 12-12-10-10',
        'Remo Hammer prono: 4 x 12',
        'Doble serrucho 30°: 4 x 10',
        'Extensión con barra: 4 x 12-12-10-10',
        'Press francés con W: 4 x 12',
        'Ext con soga tras nuca: 4 x 15-15-12-12',
        'Abd cortos: 4 x 30',
        'Espinales: 4 x 20',
      ],
      [
        'DIA 4 HOMBROS',
        'Press frontal con manc: 4 x 12-12-10-10',
        'Vuelo frontal alternado: 4 x 12',
        'Vuelos laterales: 4 x 12-12-10-10',
        'Vuelo lateral con rotación: 3 x 10',
        'Posteriores con soga: 4 x 15-15-12-12',
        'Remo al mentón: 4 x 12-12-10-10',
        'Abd acordeón: 4 x 20',
        'Toque de talón: 4 x 30',
      ],
    ]);
  });

  it('entiende una tabla pegada desde una planilla o con barras', () => {
    const expected = [['Día 1', 'Prensa: 4 x 15-12-12-10', 'Curl martillo: 3 x 12']];
    expect(short("Día 1\nEjercicio\tSeries\tReps\tDescanso\nPrensa\t4\t15-12-12-10\t1' 20\"\nCurl martillo\t3\t12\t1'")).toEqual(expected);
    expect(short('Día 1\n| Ejercicio | Series | Reps |\n| Prensa | 4 | 15-12-12-10 |\n| Curl martillo | 3 | 12 |')).toEqual(expected);
  });

  it('se arregla si no se leyeron las series o los guiones', () => {
    const rows = short(`Ejercicio Series Repeticiones
Prensa A 15-15-12-12 1
Remo al mentón 12-12-10 1
Abd bisagra 4 4 20 1
Abd cortos 4 y 30 1
Toque de talón l 30
Jalón al pecho 4 15-195-12-12
Posteriores con soga 4 15-15-172-12`);
    expect(rows[0].slice(1)).toEqual([
      'Prensa: 4 x 15-15-12-12',
      'Remo al mentón: 3 x 12-12-10',
      'Abd bisagra: 4 x 20',
      'Abd cortos: 4 x 30',
      'Toque de talón: 4 x 30',
      'Jalón al pecho: 4 x 15-15-12-12',
      'Posteriores con soga: 4 x 15-15-12-12',
    ]);
  });

  it('fuera de una tabla, un número suelto en el nombre no se toma como repeticiones', () => {
    expect(parseRoutineText('Día 1\nPrensa 45\nSentadilla 4x10')[0].items[0]).toMatchObject({ name: 'Prensa 45', sets: null, reps: '' });
  });

  it('a mano, la x se puede leer de más', () => {
    expect(parseLine('Aperturas con mancuernas 3XK12')).toMatchObject({ name: 'Aperturas con mancuernas', sets: 3, reps: '12' });
    expect(parseLine('Remo con barra 4xX10-10-8-8')).toMatchObject({ name: 'Remo con barra', sets: 4, reps: '10-10-8-8' });
  });

  it('se da cuenta si el lector separó las columnas', () => {
    expect(isSplitTable('Ejercicio\nPrensa\nCurl\nSeries\n4\n4\nRepeticiones\n12\n10')).toBe(true);
    expect(isSplitTable(PHOTO)).toBe(false);
    expect(isSplitTable('Press banca 4x10\nCurl 3 series de 12')).toBe(false);
  });
});
