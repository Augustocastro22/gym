// Capturas reales de otra app (30/12/2026): las palabras son las que devolvió el lector, con sus errores.
import { describe, expect, it } from 'vitest';
import { cardLine, findCards, looksLikeCards, type Word } from './cardPhoto';

const WIDTH = 1104;
type Read = [text: string, confidence: number, x: number, y: number, height: number];
const word = ([text, confidence, x, y, height]: Read): Word => {
  const half = text.length * 0.0108 * WIDTH;
  return { text, confidence, left: x * WIDTH - half, right: x * WIDTH + half, top: y - height / 2, bottom: y + height / 2 };
};

const FIRST: Read[] = [
  ["13:428", 91, 0.183, 90, 41], ["0", 39, 0.846, 88, 80], ["Y", 53, 0.644, 288, 38], ["AIN", 44, 0.894, 290, 83], ["|", 57, 0.061, 365, 7],
  ["NECN", 32, 0.126, 525, 38], ["62", 83, 0.309, 525, 37], ["63", 57, 0.493, 524, 36], ["Men", 35, 0.128, 728, 28], ["e", 30, 0.219, 728, 28],
  ["[a", 35, 0.869, 727, 34], ["VENTRAL", 93, 0.498, 893, 30], ["E=5", 62, 0.145, 931, 56], ["o", 81, 0.883, 891, 70], ["a", 71, 0.227, 1056, 38],
  ["e", 30, 0.773, 1049, 40], ["3", 96, 0.226, 1159, 31], ["30", 96, 0.449, 1159, 31], ["SEGS", 96, 0.526, 1158, 32], ["okg", 52, 0.735, 1161, 40],
  ["7", 86, 0.814, 1157, 35], ["RPEO", 51, 0.144, 1278, 22], ["O)", 67, 0.202, 1281, 24], ["A", 62, 0.147, 1427, 93], ["ABDOMINAL", 96, 0.344, 1453, 31],
  ["A", 69, 0.47, 1453, 30], ["1", 69, 0.503, 1453, 30], ["PIERNA", 95, 0.587, 1453, 30], ["La", 65, 0.226, 1623, 61], ["3", 97, 0.226, 1718, 31],
  ["8-8", 95, 0.499, 1718, 31], ["okg", 60, 0.735, 1720, 40], ["7", 83, 0.814, 1716, 35], ["RPEO", 68, 0.144, 1838, 23], ["(O)", 51, 0.202, 1840, 26],
  ["—", 48, 0.147, 1955, 32], ["B1RD", 35, 0.281, 2012, 30], ["DOG", 50, 0.374, 2012, 30], ["()", 58, 0.883, 2010, 71], ["a", 64, 0.227, 2175, 39],
  ["a", 43, 0.773, 2168, 41], ["3", 97, 0.226, 2277, 30], ["10-10", 96, 0.499, 2277, 31], ["okg", 61, 0.736, 2279, 40], ["7", 85, 0.814, 2275, 34],
  ["DOC", 35, 0.132, 2393, 15], ["A", 35, 0.173, 2393, 15], ["A", 55, 0.202, 2394, 13],
];
const SECOND: Read[] = [
  ["13:43", 33, 0.164, 90, 36], ["8", 33, 0.245, 90, 41], ["a", 46, 0.132, 319, 99], ["AIN", 44, 0.894, 290, 83], ["|", 87, 0.06, 366, 5],
  ["==", 32, 0.896, 365, 44], ["B2", 64, 0.309, 525, 35], ["(|", 54, 0.419, 524, 76], ["83", 65, 0.493, 524, 36], ["|", 40, 0.597, 524, 76],
  ["Bs", 81, 0.677, 525, 35], ["7", 56, 0.139, 765, 50], ["DOMINADAS", 76, 0.347, 815, 30], ["AUSTRALIANAS", 73, 0.601, 815, 30], ["Lay", 46, 0.228, 983, 59],
  ["a", 47, 0.773, 970, 40], ["4", 97, 0.226, 1080, 29], ["8", 96, 0.5, 1080, 30], ["Okg", 62, 0.735, 1082, 40], ["7", 90, 0.814, 1078, 35],
  ["RPEO", 81, 0.159, 1201, 26], ["O)", 71, 0.203, 1203, 37], ["—", 33, 0.151, 1321, 41], ["—", 72, 0.113, 1342, 4], ["E", 57, 0.199, 1342, 2],
  ["La", 32, 0.12, 1368, 111], ["Box", 86, 0.275, 1374, 32], ["sQUAT", 86, 0.383, 1378, 39], ["()", 54, 0.881, 1372, 78], ["ay", 40, 0.23, 1543, 59],
  ["a", 61, 0.773, 1529, 40], ["4", 96, 0.226, 1639, 30], ["12", 96, 0.499, 1639, 31], ["8kg", 77, 0.736, 1641, 40], ["7", 90, 0.813, 1637, 34],
  ["RPEO", 87, 0.145, 1759, 23], ["O", 75, 0.202, 1762, 25], ["VY", 65, 0.703, 1759, 33], ["Ver", 96, 0.755, 1759, 22], ["progreso", 96, 0.853, 1765, 24],
  ["72", 50, 0.08, 1947, 73], ["BLOQUE", 96, 0.221, 1948, 42], ["A", 88, 0.911, 1952, 94], ["——", 37, 0.146, 2066, 42], ["til", 30, 0.198, 2079, 76],
  ["PRESS", 91, 0.293, 2083, 31], ["INCLINADO", 91, 0.459, 2083, 31], ["CON", 96, 0.606, 2083, 31], ["O", 83, 0.883, 2107, 70], ["PEN", 37, 0.147, 2134, 65],
  ["MANCUERNAS", 92, 0.363, 2135, 30], ["E", 40, 0.227, 2272, 38], ["a", 64, 0.773, 2264, 40], ["4", 96, 0.226, 2374, 29], ["po", 72, 0.5, 2374, 31],
  ["5kg", 91, 0.736, 2376, 40], ["7", 92, 0.814, 2372, 34],
];

const read = (words: Read[]) => findCards(words.map(word), WIDTH);

describe('capturas con tarjetas', () => {
  it('ubica cada ejercicio con sus series y repeticiones', () => {
    expect(read(FIRST).map((c) => [c.sets, c.reps])).toEqual([
      ['3', '30 segs'],
      ['3', '8-8'],
      ['3', '10-10'],
    ]);
  });

  it('señala dónde está el nombre, sin la fotito de al lado', () => {
    for (const c of read(FIRST)) expect(c.box.left / WIDTH).toBeCloseTo(0.24, 1);
    const [one, , two] = read(SECOND);
    expect(two.box.height).toBeGreaterThan(one.box.height * 1.4); // ocupa dos renglones
  });

  it('no confunde los títulos de bloque con el nombre, y tolera un número tapado', () => {
    expect(read(SECOND).map((c) => cardLine(c, ''))).toEqual([
      'Dominadas australianas 4x8',
      'Box squat 4x12',
      'Press inclinado con mancuernas 4 series',
    ]);
  });

  it('limpia lo que queda de los íconos', () => {
    const card = { name: '', sets: '2', reps: '10', box: { left: 0, top: 0, width: 1, height: 1 } };
    expect(cardLine(card, 'CADERA 90/90 (>) O\n')).toBe('Cadera 90/90 2x10');
    expect(cardLine(card, '| ABDOMINAL A 1 PIERNA ()\n=')).toBe('Abdominal a 1 pierna 2x10');
    expect(cardLine(card, '—\n')).toBe('');
  });

  it('no toma por tarjetas una rutina escrita ni una tabla', () => {
    expect(looksLikeCards('Press banca 4x10 60kg\nSentadilla 4x8 80 kg\nRemo 4x10 50kg')).toBe(false);
    expect(looksLikeCards('Ejercicio Series Repeticiones\nPrensa 4 12\nEjercicio Series Repeticiones')).toBe(false);
    expect(looksLikeCards('Series Reps\n2 10\nRPEO (O\nSeries Reps\n2 10')).toBe(true);
    expect(findCards([], WIDTH)).toEqual([]);
  });
});
