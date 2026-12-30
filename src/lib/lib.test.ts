import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, formatShort, weekDates, weekStart } from './dates';
import { formatWeight, groupByDate, summarizeSets, volume } from './stats';
import { newId } from './ids';
import { groupsLabel, sameGroups } from '../data/types';

describe('fechas', () => {
  it('la semana empieza el lunes', () => {
    expect(weekStart('2026-12-17')).toBe('2026-12-14'); // jueves -> lunes
    expect(weekStart('2026-12-14')).toBe('2026-12-14'); // lunes
    expect(weekStart('2026-12-20')).toBe('2026-12-14'); // domingo
    expect(weekStart('2027-01-01')).toBe('2026-12-28'); // cruza el año
  });

  it('lista los 7 días de la semana', () => {
    expect(weekDates('2026-12-28')).toEqual([
      '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03',
    ]);
  });

  it('suma días y los cuenta', () => {
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(daysBetween('2026-12-10', '2026-12-17')).toBe(7);
  });

  it('formatea corto en español', () => {
    expect(formatShort('2026-12-17')).toBe('jue 17/12');
  });
});

describe('series', () => {
  const sets = [
    { date: '2026-12-10', order: 2, weight: 40, reps: 10 },
    { date: '2026-12-10', order: 1, weight: 40, reps: 10 },
    { date: '2026-12-10', order: 3, weight: 40, reps: 8 },
    { date: '2026-12-17', order: 1, weight: 42.5, reps: 8 },
    { date: '2026-12-17', order: 2, weight: 40, reps: 6 },
  ];

  it('calcula el volumen', () => {
    expect(volume(sets.slice(0, 3))).toBe(1120);
  });

  it('resume con el mismo peso', () => {
    expect(summarizeSets(sets.slice(0, 3))).toBe('40 kg × 10 / 10 / 8');
  });

  it('resume con pesos distintos', () => {
    expect(summarizeSets(sets.slice(3))).toBe('42,5×8 / 40×6 kg');
  });

  it('agrupa por día, el más nuevo primero', () => {
    const days = groupByDate(sets);
    expect(days.map((d) => d.date)).toEqual(['2026-12-17', '2026-12-10']);
    expect(days[1].sets.map((s) => s.order)).toEqual([1, 2, 3]);
    expect(days[0].maxWeight).toBe(42.5);
    expect(days[0].volume).toBe(42.5 * 8 + 40 * 6);
  });

  it('con ladrillos dice la cantidad, y nunca suma ladrillos con kilos', () => {
    const plates = [
      { date: '2026-12-30', order: 1, weight: 8, reps: 12, unit: 'ladrillos' as const },
      { date: '2026-12-30', order: 2, weight: 8, reps: 10, unit: 'ladrillos' as const },
    ];
    expect(summarizeSets(plates)).toBe('8 ladrillos × 12 / 10');
    expect(summarizeSets([plates[0], { ...plates[1], weight: 9 }])).toBe('8×12 / 9×10 ladrillos');
    expect(groupByDate(plates)[0]).toMatchObject({ unit: 'ladrillos', volume: 176 });
    const mixed = [plates[0], { ...plates[1], weight: 40, unit: undefined }];
    expect(summarizeSets(mixed)).toBe('8 ladrillos × 12 / 40 kg × 10');
    expect(groupByDate(mixed)[0].unit).toBeNull();
  });

  it('formatea pesos con coma decimal', () => {
    expect(formatWeight(40)).toBe('40');
    expect(formatWeight(37.5)).toBe('37,5');
    expect(formatWeight(1.25)).toBe('1,25');
  });
});

describe('ids', () => {
  it('genera ids distintos con formato UUID', () => {
    const a = newId();
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(newId()).not.toBe(a);
  });
});


describe('nombres de los grupos', () => {
  it('arma el nombre del día', () => {
    expect(groupsLabel(['triceps', 'pecho'])).toBe('Pecho y tríceps');
    expect(groupsLabel(['triceps', 'hombros', 'pecho'])).toBe('Pecho, hombros y tríceps');
    expect(groupsLabel(['piernas'])).toBe('Piernas');
    expect(groupsLabel([])).toBe('Entrenamiento');
  });

  it('compara sin importar el orden', () => {
    expect(sameGroups(['biceps', 'espalda'], ['espalda', 'biceps'])).toBe(true);
    expect(sameGroups(['biceps'], ['espalda', 'biceps'])).toBe(false);
  });
});
