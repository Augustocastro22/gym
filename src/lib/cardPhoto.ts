// Capturas de otras apps de rutinas, que muestran cada ejercicio en una tarjeta: el nombre y, abajo,
// las series, las repeticiones y el peso en tres columnas, con fotitos e íconos que se leen como basura.
// Los números se leen bien de una; el nombre se ubica acá y ocr.ts vuelve a leer solo ese pedazo.

export interface Word {
  text: string;
  confidence: number; // 0 a 100
  // Dónde está, en puntos de la imagen.
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface Card {
  /** Lo que se leyó del nombre en la primera pasada, por si la segunda no saca nada. */
  name: string;
  sets: string;
  reps: string;
  /** Dónde está el nombre. */
  box: { left: number; top: number; width: number; height: number };
}

/** Por lo que se leyó de corrido, ¿parece una de estas capturas? */
export function looksLikeCards(text: string): boolean {
  const lines = text.split(/\r?\n/);
  const count = (re: RegExp) => lines.filter((l) => re.test(l)).length;
  return Math.max(count(/^\W*series?\W+reps?\b/i), count(/\bRPE/), count(/^(?!.*[a-z]{4}).*\b[\dOo]{1,3}\s?kg\b/i)) >= 2;
}

const letters = (s: string) => (s.match(/\p{L}/gu) ?? []).length;
const middle = (w: Word) => (w.top + w.bottom) / 2;
const height = (w: Word) => w.bottom - w.top;
const UNIT = /^(segs?|segundos?|mins?|minutos?)\.?$/i;
const NOT_A_NAME = /^\W*(rpe\w*|ver|progreso|series?|reps?|repeticiones|peso)\W*$/i;

interface Values {
  sets: string;
  reps: string;
  y: number;
  size: number; // alto de los números: el nombre está escrito más o menos igual
}

/** Los renglones con números en tres columnas. Alguna puede faltar, si quedó tapada en la captura. */
function findValues(words: Word[], width: number): Values[] {
  const found: Values[] = [];
  const x = (w: Word) => (w.left + w.right) / 2 / width;
  const isSets = (w: Word) => x(w) > 0.12 && x(w) < 0.36 && /^([1-9]|1\d|20)$/.test(w.text);
  const isReps = (w: Word) => x(w) >= 0.36 && x(w) < 0.62 && /^\d{1,3}([-/]\d{1,3})*$/.test(w.text);
  const isWeight = (w: Word) => x(w) >= 0.62 && x(w) < 0.9 && /^[\dOo][\dOo.,]{0,4}(kg|lb)$/i.test(w.text);
  for (const anchor of words.filter((w) => w.confidence >= 50 && (isSets(w) || isReps(w)))) {
    const y = middle(anchor);
    if (found.some((v) => Math.abs(v.y - y) < v.size)) continue;
    const row = words.filter((w) => w.confidence >= 40 && Math.abs(middle(w) - y) < height(anchor) * 0.5);
    if (row.some((w) => letters(w.text) > 3 && !UNIT.test(w.text))) continue;
    const sets = row.find((w) => isSets(w) && w.confidence >= 50)?.text ?? '';
    const reps = row.find((w) => isReps(w) && w.confidence >= 50)?.text ?? '';
    if ([sets, reps, row.some(isWeight)].filter(Boolean).length < 2) continue;
    const unit = reps && row.find((w) => UNIT.test(w.text))?.text.toLowerCase();
    found.push({ sets, reps: unit ? `${reps} ${unit}` : reps, y, size: height(anchor) });
  }
  return found.sort((a, b) => a.y - b.y);
}

/** Las tarjetas de la captura, de arriba a abajo. Vacío si no era de este tipo. */
export function findCards(words: Word[], width: number): Card[] {
  const rows = findValues(words, width);
  const names = rows.map(({ y, size }, i) => {
    const from = rows[i - 1]?.y ?? -Infinity;
    const candidates = words
      .filter((w) => {
        const h = height(w) / size;
        const readable = w.confidence >= 80 || (w.confidence >= 30 && h > 0.6 && h < 1.7);
        return readable && letters(w.text) >= 3 && !NOT_A_NAME.test(w.text) && middle(w) > from + size && middle(w) < y - size;
      })
      .sort((a, b) => middle(b) - middle(a));
    // De abajo para arriba. Un título de bloque ("Activación", "2 bloque") queda lejos del nombre que sigue.
    const name: Word[] = [];
    for (const w of candidates) {
      if (name.length > 0 && middle(name[name.length - 1]) - middle(w) > size * 2.4) break;
      name.push(w);
    }
    return name;
  });

  // Los nombres empiezan todos en el mismo lugar, después de la fotito: el de más a la izquierda que se leyó bien.
  const sure = names.flat().filter((w) => w.confidence >= 85);
  const left = Math.max(0, Math.min(...(sure.length > 0 ? sure : names.flat()).map((w) => w.left)) - width * 0.01);

  return rows.flatMap(({ sets, reps, size }, i): Card[] => {
    const name = names[i];
    if (name.length === 0) return [];
    const top = Math.max(0, Math.min(...name.map(middle)) - size * 1.1);
    const bottom = Math.max(...name.map(middle)) + size * 1.1;
    const inOrder = name
      .filter((w) => w.confidence >= 60 && w.right > left)
      .sort((a, b) => (Math.abs(middle(a) - middle(b)) > size * 0.8 ? middle(a) - middle(b) : a.left - b.left));
    return [
      {
        name: inOrder.map((w) => w.text).join(' '),
        sets,
        reps,
        box: { left: Math.round(left), top: Math.round(top), width: Math.round(width - left), height: Math.round(bottom - top) },
      },
    ];
  });
}

/** El renglón de un ejercicio, como lo entiende routineText.ts: "Box squat 4x12". */
export function cardLine({ sets, reps, name }: Card, read: string): string {
  const clean = (s: string) =>
    s
      .split(/\n/)
      .map((line) => {
        const w = line.replace(/[^\p{L}\d /.°-]/gu, ' ').split(/\s+/).filter(Boolean);
        // Restos de los íconos: a los costados, o un renglón sin ninguna palabra.
        while (w.length > 0 && !/^\d{2}/.test(w[w.length - 1]) && letters(w[w.length - 1]) < 2) w.pop();
        while (w.length > 0 && letters(w[0]) < 2) w.shift();
        return w.some((t) => letters(t) >= 3) ? w.join(' ') : '';
      })
      .filter(Boolean)
      .join(' ')
      .toLocaleLowerCase('es');
  const text = clean(read) || clean(name);
  if (!text) return '';
  const target = sets && reps ? `${sets}x${reps}` : sets ? `${sets} series` : `x ${reps}`;
  return `${text.charAt(0).toLocaleUpperCase('es')}${text.slice(1)} ${target}`;
}
