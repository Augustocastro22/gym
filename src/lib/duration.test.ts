import { describe, expect, it } from 'vitest';
import { CATALOG } from '../data/defaults';
import { guessEquipment } from '../data/equipment';
import { bumpTime, clock, guessTimed, isTimed, targetSeconds, timeGoal, withTimeUnit } from './duration';

describe('cuáles son por tiempo', () => {
  it('de los que trae la app, solo las planchas', () => {
    const timed = CATALOG.filter((e) => isTimed({ id: e.id, name: e.name })).map((e) => e.name);
    expect(timed).toEqual(['Plancha', 'Plancha lateral']);
  });

  it('por el nombre', () => {
    for (const n of ['PLANCHA', 'Plancha abdominal', 'Estiramiento de isquios', 'Sentadilla isométrica', 'Sentadilla contra la pared', 'Paseo del granjero', 'Bici', 'Elíptico'])
      expect(guessTimed(n), n).toBe(true);
    for (const n of ['Remo en plancha', 'Plancha con toque de hombros', 'Angelitos en la pared', 'Abdominales bicicleta', 'Curl con soga', 'Caminata lateral con banda', 'Movilidad de cadera'])
      expect(guessTimed(n), n).toBe(false);
  });

  it('manda lo que eligió la persona, después la rutina, después la última vez', () => {
    const e = { id: 'x', name: 'Equilibrio' };
    const last = [{ timed: 1 as const }];
    expect(isTimed(e)).toBe(false);
    expect(isTimed(e, { target: { reps: '30 seg' } })).toBe(true);
    expect(isTimed(e, { last })).toBe(true);
    expect(isTimed(e, { target: { reps: '10' }, last })).toBe(false);
    expect(isTimed({ ...e, measure: 'reps' }, { target: { reps: '30 seg' }, last })).toBe(false);
    expect(isTimed({ ...e, name: 'Plancha', measure: 'reps' })).toBe(false);
    expect(isTimed({ ...e, name: 'Plancha' }, { target: { reps: '30' } })).toBe(true);
  });
});

describe('con qué se hacen', () => {
  it('si no se reconoce, sin peso', () => {
    expect(guessEquipment('Sentadilla en la pared')).toBe('sinpeso');
    expect(guessEquipment('Paseo del granjero')).toBe('mancuernas');
    expect(guessEquipment('Press raro')).toBe('barra');
  });
});

describe('tiempos', () => {
  it('se muestran como reloj', () => {
    expect([5, 30, 60, 95, 600].map(clock)).toEqual(['0:05', '0:30', '1:00', '1:35', '10:00']);
  });

  it('suma y resta de a 15 segundos, en números redondos', () => {
    expect([30, 45, 20, 6, 285, 300].map((s) => bumpTime(s, 1))).toEqual([45, 60, 30, 15, 300, 360]);
    expect([60, 45, 20, 15, 6, 300, 600].map((s) => bumpTime(s, -1))).toEqual([45, 30, 15, 15, 6, 240, 540]);
  });

  it('lee los segundos de la rutina', () => {
    const cases: [string, number[]][] = [
      ['30 seg', [30]], ['30s', [30]], ['1 min', [60]], ['1 minuto', [60]], ['1:30', [90]], ['1 min 30 seg', [90]],
      ['30-45-60 seg', [30, 45, 60]], ['30 a 45 seg', [30]], ['1-2 min', [60, 120]],
      ['45', [45]], ['1', [60]], ['', []], ['al fallo', []],
    ];
    for (const [text, seconds] of cases) expect(targetSeconds(text), text).toEqual(seconds);
  });

  it('las repeticiones de la rutina no se toman como segundos', () => {
    expect(timeGoal({ id: 'seed-plancha', name: 'Plancha' }, '30')).toBe('30 seg');
    expect(timeGoal({ id: 'seed-bird-dog', name: 'Bird dog' }, '10')).toBe('');
    expect(timeGoal({ id: 'seed-bird-dog', name: 'Bird dog' }, '20 seg')).toBe('20 seg');
  });

  it('agrega la unidad si falta', () => {
    expect(['30', '1', '30 seg', '1:30', '', 'al fallo'].map(withTimeUnit)).toEqual(['30 seg', '1 min', '30 seg', '1:30', '', 'al fallo']);
  });
});
