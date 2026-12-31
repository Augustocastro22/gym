import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, formatPastDay, formatRest, formatShort, isLive, weekDates, weekStart } from './dates';
import { equipmentOf, guessEquipment } from '../data/equipment';
import { formatWeight, groupByDate, kgEquivalent, summarizeSets, timeByDay, volume, volumeByDay } from './stats';

describe('series por tiempo', () => {
  const s = (date: string, order: number, reps: number, more = {}) => ({ date, order, weight: 0, reps, timed: 1 as const, ...more });

  it('se resumen y se suman como tiempo', () => {
    const sets = [s('2026-12-28', 1, 30), s('2026-12-28', 2, 45), s('2026-12-30', 1, 60)];
    expect(summarizeSets(sets.slice(0, 2))).toBe('0:30 / 0:45');
    expect(summarizeSets([s('2026-12-28', 1, 30, { weight: 10 })])).toBe('10 kg × 0:30');
    expect(groupByDate(sets)[1]).toMatchObject({ volume: 75, unit: 'segundos' });
    expect(timeByDay(sets)).toEqual([
      { date: '2026-12-28', value: 75 },
      { date: '2026-12-30', value: 60 },
    ]);
  });

  it('no se mezclan con las de repeticiones', () => {
    const mixed = [s('2026-12-28', 1, 30), { date: '2026-12-28', order: 2, weight: 0, reps: 12 }];
    expect(summarizeSets(mixed)).toBe('0:30 / 12');
    expect(groupByDate(mixed)[0].unit).toBeNull();
    expect(timeByDay(mixed)).toEqual([{ date: '2026-12-28', value: 30 }]);
  });
});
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
    expect(formatPastDay('2026-12-29', '2026-12-30')).toBe('Ayer, mar 29/12');
    expect(formatPastDay('2026-12-28', '2026-12-30')).toBe('lun 28/12');
  });

  it('formatea el descanso', () => {
    expect([45, 60, 90, 105, 120, 135].map(formatRest)).toEqual(['45 s', '1 min', '90 s', '105 s', '2 min', '2:15 min']);
  });

  it('distingue el entrenamiento en curso del que se carga después', () => {
    const at = (d: string) => new Date(d); // hora local
    const iso = (d: string) => at(d).toISOString();
    const now = at('2026-12-30T00:30:00');
    expect(isLive({ date: '2026-12-30', createdAt: iso('2026-12-30T00:10:00') }, undefined, now)).toBe(true);
    // Empezó anoche y siguió después de la medianoche.
    const lastNight = { date: '2026-12-29', createdAt: iso('2026-12-29T23:00:00') };
    expect(isLive(lastNight, iso('2026-12-30T00:20:00'), now)).toBe(true);
    expect(isLive(lastNight, iso('2026-12-29T23:50:00'), at('2026-12-30T10:00:00'))).toBe(false);
    // El de ayer, cargado hoy de memoria.
    expect(isLive({ date: '2026-12-29', createdAt: iso('2026-12-30T00:20:00') }, undefined, now)).toBe(false);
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

  it('pasa las libras a kilos para comparar, y muestra lo que se anotó', () => {
    const lb = [
      { date: '2026-12-30', order: 1, weight: 100, reps: 10, unit: 'lb' as const },
      { date: '2026-12-30', order: 2, weight: 90, reps: 10, unit: 'lb' as const },
    ];
    expect(summarizeSets(lb)).toBe('100×10 / 90×10 lb');
    expect(kgEquivalent(lb)).toBe('40,8 a 45,4 kg');
    expect(kgEquivalent([lb[1]])).toBe('40,8 kg');
    const day = groupByDate(lb)[0];
    expect(day.unit).toBe('kg');
    expect(day.volume).toBeCloseTo(1900 * 0.45359237);
    const all = volumeByDay([...lb, { date: '2026-12-17', order: 1, weight: 40, reps: 10 }], 'lb');
    expect(all).toMatchObject({ unit: 'kg', left: 0 });
    expect(all.points[0]).toEqual({ date: '2026-12-17', value: 400 });
    expect(all.points[1].value).toBeCloseTo(1900 * 0.45359237);
  });

  it('con el peso del ladrillo pasa a kilos; si falta en alguna serie, cuenta ladrillos', () => {
    const known = { date: '2026-12-30', order: 1, weight: 8, reps: 10, unit: 'ladrillos' as const, plateWeight: 5 };
    const inLb = { ...known, date: '2026-12-29', plateWeight: 10, plateUnit: 'lb' as const };
    const unknown = { ...known, date: '2026-12-28', plateWeight: undefined };
    expect(kgEquivalent([known])).toBe('40 kg');
    expect(kgEquivalent([inLb])).toBe('36,3 kg');
    expect(kgEquivalent([known, unknown])).toBe('');
    expect(groupByDate([known])[0]).toMatchObject({ unit: 'kg', volume: 400 });
    expect(volumeByDay([known, inLb], 'ladrillos').unit).toBe('kg');
    expect(volumeByDay([known, unknown], 'ladrillos')).toEqual({
      unit: 'ladrillos',
      left: 0,
      points: [{ date: '2026-12-28', value: 80 }, { date: '2026-12-30', value: 80 }],
    });
    // Una serie en kilos no se puede comparar con ladrillos sin peso: queda afuera y se avisa.
    const kg = { date: '2026-12-27', order: 1, weight: 40, reps: 10 };
    expect(volumeByDay([unknown, kg], 'ladrillos')).toMatchObject({ unit: 'ladrillos', left: 1 });
    expect(volumeByDay([unknown, kg], 'kg')).toMatchObject({ unit: 'kg', left: 1 });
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

describe('ejercicios sin peso', () => {
  const sets = [
    { date: '2026-12-28', order: 1, weight: 0, reps: 10 },
    { date: '2026-12-30', order: 1, weight: 0, reps: 12 },
    { date: '2026-12-30', order: 2, weight: 0, reps: 10 },
  ];

  it('muestra y suma solo las repeticiones', () => {
    expect(summarizeSets(sets.slice(1))).toBe('12 / 10');
    expect(kgEquivalent(sets.map((s) => ({ ...s, unit: 'lb' as const })))).toBe('');
    expect(groupByDate(sets)[0]).toMatchObject({ unit: 'repeticiones', volume: 22 });
  });

  it('los reconoce por el nombre, sin tocar los que trae la app', () => {
    for (const n of ['Angelito boca arriba', 'Cadera 90/90', 'Rodilla', 'Movilidad de tobillo con barra', 'Plancha con toque'])
      expect(guessEquipment(n)).toBe('sinpeso');
    expect(guessEquipment('Plancha con disco')).toBe('discos');
    expect(guessEquipment('Empuje de cadera con barra')).toBe('barra');
    expect(equipmentOf({ id: 'seed-plancha', name: 'Plancha', equipment: 'discos' })).toBe('discos');
  });
});
