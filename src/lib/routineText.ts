// Convierte el texto de una rutina (leído de una foto, o pegado) en rutinas con ejercicios y objetivos.
// Ejemplos de renglones que entiende:
//   "Press banca 4x10"            "4 x 12 curl alternado"
//   "Remo con barra 4x12-10-8-6"  "Vuelos laterales 3 series de 15"
//   "Sentadilla 4 x 8 a 10"       "Día 2 - Espalda y bíceps"  (empieza otra rutina)
//   "Prensa 4 15-12-12-10 1' 20""  (tabla: ejercicio, series, repeticiones y descanso, que no se usa)
// También corrige errores típicos de la lectura de fotos: "4x1O" -> 4x10, "3xl2" -> 3x12.

import type { MuscleGroup } from '../data/types';

export interface ParsedItem {
  raw: string; // renglón tal como se leyó
  name: string; // nombre del ejercicio, sin el objetivo
  sets: number | null;
  reps: string;
}

export interface ParsedRoutine {
  name: string;
  groups: MuscleGroup[];
  items: ParsedItem[];
}

const GROUP_WORDS: [RegExp, MuscleGroup][] = [
  [/^pechos?$|^pectorales?$/, 'pecho'],
  [/^espaldas?$|^dorsales?$/, 'espalda'],
  [/^hombros?$|^deltoides$/, 'hombros'],
  [/^biceps?$/, 'biceps'],
  [/^triceps?$/, 'triceps'],
  [/^piernas?$|^cuadriceps$|^isquios?$|^gluteos?$|^femorales?$|^gemelos$/, 'piernas'],
  [/^abdominales?$|^abdomen$|^abs$|^core$/, 'abdominales'],
];
const CONNECTORS = /^(y|e|\+|\/|-|,|&|con)$/;
const WEEKDAYS = /^(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/;

export function plain(s: string): string {
  return s
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function groupOf(word: string): MuscleGroup | null {
  const w = plain(word).replace(/[^a-z]/g, '');
  for (const [re, g] of GROUP_WORDS) if (re.test(w)) return g;
  return null;
}

/** Grupos musculares nombrados en un texto, por ejemplo "Día 1: pecho y tríceps". */
export function groupsInText(text: string): MuscleGroup[] {
  const found: MuscleGroup[] = [];
  for (const word of text.split(/[\s,/+&:()-]+/)) {
    const g = groupOf(word);
    if (g && !found.includes(g)) found.push(g);
  }
  return found;
}

// Dígitos tal como los puede leer la foto: la O por 0, la l / I / | por 1.
const D = '[0-9oOlI|]';
const fixDigits = (s: string) => s.replace(/[oO]/g, '0').replace(/[lI|]/g, '1');

// series x repeticiones: "4x10", "4 x 12-10-8-6", "3x8 a 10", "4x(12/10/8)". Escrita a mano, la x se puede leer "xX" o "XK".
const SETS_X_REPS = new RegExp(
  `(?<![A-Za-zÀ-ÿ0-9])(${D}{1,2})\\s*[xX×*][xXkK]?\\s*\\(?\\s*(${D}{1,3}(?:\\s*(?:[-/,]|a)\\s*${D}{1,3})*)\\s*\\)?(?![A-Za-zÀ-ÿ0-9])`,
);
// "3 series de 12", "4 series x 10", "4 sets de 8"
const SETS_OF_REPS = new RegExp(
  `(?<![A-Za-zÀ-ÿ0-9])(${D}{1,2})\\s*(?:series?|sets?)\\s*(?:de|x|×)?\\s*(${D}{1,3}(?:\\s*(?:[-/,]|a)\\s*${D}{1,3})*)?`,
  'i',
);
// solo repeticiones: "x 20", "20 reps", "15 repeticiones"
const ONLY_REPS = new RegExp(`(?:(?<![A-Za-zÀ-ÿ0-9])[xX×]\\s*(${D}{1,3})(?![A-Za-zÀ-ÿ0-9])|(${D}{1,3})\\s*(?:reps?|repeticiones)\\b)`, 'i');

// Renglón de tabla: nombre, series y repeticiones en columnas. Lo que sigue (el descanso, "(negativas)") no se usa.
// Entre las dos puede quedar un resto de la línea ("Abd bisagra 4 y 20") o las series repetidas ("4 4 20").
const COLUMNS = /^(.*?[A-Za-zÀ-ÿ].*?)\s+([1-9]|10)\s+(?:(?:\2|[^\d\s])\s+(?=[1-9]\d))?(\d{1,8}(?:\s?[-/,]\s?\d{1,8})*)(?![\dA-Za-zÀ-ÿ])/;
// En una tabla, sin las series: dos ejercicios que comparten la celda, o un 4 que no se leyó (o se leyó "A").
// La "l" suelta es un resto de la línea vertical.
const NAME_AND_REPS = /^(.*?[A-Za-zÀ-ÿ]{3}.*?)(?:\s+[AEa+lI!])?\s+(\d{1,8}(?:\s?[-/,]\s?\d{1,8})*)(\s*(?:minutos?|min|segundos?|seg)\b)?(?![\dA-Za-zÀ-ÿ])/;

// La unidad pegada al número: "3x30 seg", "1 min". Si después dice que es el descanso, no cuenta.
const TIME_UNIT = /^\s*(segs?|segundos?|s|mins?|minutos?)\b\.?(?!\s*(?:de\s+)?(?:descanso|pausa))/i;
// "3x1:30"
const CLOCK_REST = /^:[0-5]\d(?!\d)/;
// Solo el tiempo: "Plancha 1 minuto", "Bici 10 min".
const ONLY_TIME = /^(.*?[A-Za-zÀ-ÿ]{3}.*?)\s+(\d{1,3}(?:\s*[-/]\s*\d{1,3})*)\s*(segs?|segundos?|mins?|minutos?)\.?$/i;

/**
 * Guiones que la foto perdió o leyó como un número: "1515-12-12" -> "15-15-12-12", "15-195-12" -> "15-15-12".
 * Lo segundo solo si al sacar una cifra queda igual que el de al lado: nadie hace 195 repeticiones.
 */
function fixDashes(reps: string): string {
  const parts = reps.split('-').flatMap((n) => {
    const pairs = n.length >= 4 && n.length % 2 === 0 ? n.match(/\d\d/g)! : [];
    return pairs.length > 0 && pairs.every((p) => Number(p) >= 6 && Number(p) <= 50) ? pairs : [n];
  });
  return parts
    .map((n, i) => {
      if (parts.length < 2 || !/^\d{3}$/.test(n)) return n;
      const shorter = [n[0] + n[1], n[0] + n[2], n[1] + n[2]];
      return shorter.find((s) => s === parts[i - 1] || s === parts[i + 1]) ?? n;
    })
    .join('-');
}

const TABLE_WORDS = [/ejerc/, /series?\b|\bsets\b/, /repet|\breps\b/, /descans/];

/** Títulos de las columnas de una tabla: "Ejercicio  Series  Repeticiones  Descanso". */
function isTableHead(line: string): boolean {
  const p = plain(line);
  return !/\d/.test(p) && TABLE_WORDS.filter((re) => re.test(p)).length >= 2;
}

/** ¿El lector de fotos leyó una tabla por columnas? Los títulos quedan solos, cada uno en su renglón. */
export function isSplitTable(text: string): boolean {
  const lines = plain(text).split(/\r?\n/).map((l) => l.trim());
  return lines.some((l) => /^(series|sets)$/.test(l)) || lines.some((l) => /^(repeticiones|reps)$/.test(l));
}

/** Saca los restos de las líneas de una tabla: "Prensa | 4 | 12" -> "Prensa 4 12". */
const withoutBars = (line: string) =>
  line.replace(/(^|\s)[|¦[\]_]+(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();

function cleanReps(s: string | undefined): string {
  if (!s) return '';
  return fixDigits(s)
    .replace(/\s*([-/,])\s*/g, '-')
    .replace(/\s+a\s+/g, ' a ')
    .trim();
}

function cleanName(s: string): string {
  return s
    .replace(/(\d{2})\s*[*%"”“º]\s*$/, '$1°')
    .replace(/\b(series?|sets?|reps?|repeticiones|de)\s*$/i, '')
    .replace(/^[\s\-–—•·*>:.,;)_"“”'‘’«]+|[\s\-–—•·*>:.,;(]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Separa un renglón en nombre del ejercicio y objetivo. */
export function parseLine(line: string): ParsedItem | null {
  const raw = line.trim();
  // Viñetas y numeración: "- ", "• ", "1. ", "2) "
  // Y la unidad de tiempo separada del número: "3x30seg" -> "3x30 seg".
  const text = raw
    .replace(/^[\s\-–—•·*>]+/, '')
    .replace(/^\d{1,2}\s*[.)]\s+/, '')
    .replace(/(\d)(segs?|segundos?|s|mins?|minutos?)(?![A-Za-zÀ-ÿ0-9])/gi, '$1 $2');
  if ((text.match(/[A-Za-zÀ-ÿ]/g) ?? []).length < 3) return null;

  let sets: number | null = null;
  let reps = '';
  let name = text;
  /** Lo que sigue al número, si dice que es un tiempo: " seg" o ":30". */
  const timeAfter = (m: RegExpMatchArray) => {
    const after = text.slice(m.index! + m[0].length);
    const rest = after.match(CLOCK_REST)?.[0];
    if (rest) return { text: rest, reps: rest };
    const unit = after.match(TIME_UNIT);
    return unit ? { text: unit[0], reps: ` ${unit[1].toLowerCase()}` } : { text: '', reps: '' };
  };

  // "Doble serrucho 30* 4 10": es un ángulo (30°) mal leído, no 30 series.
  const x = text.match(SETS_X_REPS);
  const a = x && Number(fixDigits(x[1])) <= 20 ? x : null;
  const b = a ? null : text.match(SETS_OF_REPS);
  const c = a || b ? null : text.match(ONLY_REPS);
  if (a) {
    sets = Number(fixDigits(a[1]));
    // "Plancha 3x30 seg"
    const time = timeAfter(a);
    reps = cleanReps(a[2]) + time.reps;
    name = text.replace(a[0] + time.text, ' ');
  } else if (b) {
    sets = Number(fixDigits(b[1]));
    const time = b[2] ? timeAfter(b) : { text: '', reps: '' };
    reps = cleanReps(b[2]) + time.reps;
    name = text.replace(b[0] + time.text, ' ');
  } else if (c) {
    const time = c[1] ? timeAfter(c) : { text: '', reps: '' };
    reps = cleanReps(c[1] ?? c[2]) + time.reps;
    name = text.replace(c[0] + time.text, ' ');
  } else {
    const t = text.match(COLUMNS);
    if (t) {
      name = t[1];
      sets = Number(t[2]);
      reps = fixDashes(cleanReps(t[3])) + timeAfter(t).reps;
    } else {
      const time = /descans|pausa/i.test(text) ? null : text.match(ONLY_TIME);
      if (time) {
        name = time[1];
        reps = `${cleanReps(time[2])} ${time[3].toLowerCase()}`;
      }
    }
  }

  name = cleanName(name);
  if ((name.match(/[A-Za-zÀ-ÿ]/g) ?? []).length < 3) return null;
  if (sets !== null && (sets < 1 || sets > 20)) sets = null;
  return { raw, name, sets, reps };
}

/** Renglón de una tabla al que le faltan las series: se toman de las repeticiones ("12-12-10") o del de arriba. */
function parseIncompleteRow(line: string, above: ParsedItem | undefined): ParsedItem | null {
  const m = line.match(NAME_AND_REPS);
  if (!m) return null;
  const item = parseLine(m[1]);
  if (!item || item.sets !== null || item.reps) return null;
  const reps = fixDashes(cleanReps(m[2]));
  const perSet = reps.split('-').length;
  return { ...item, raw: line, sets: perSet > 2 ? perSet : (above?.sets ?? null), reps: reps + (m[3] ?? '') };
}

/** ¿El renglón es un título de día ("Día 1", "Lunes", "Pecho y tríceps:") y no un ejercicio? */
export function isHeader(line: string): boolean {
  const text = line.trim().replace(/^[\s\-–—•·*>#]+/, '');
  const p = plain(text);
  if (SETS_X_REPS.test(text) || SETS_OF_REPS.test(text)) return false;
  if (/^(dia|rutina|semana)\s*[0-9a-z]?\b/.test(p) || /^dia\s*\d/.test(p) || WEEKDAYS.test(p)) return true;
  const words = p.split(/[\s,/+&:()-]+/).filter(Boolean);
  if (words.length > 0 && words.every((w) => groupOf(w) || CONNECTORS.test(w))) return true;
  return false;
}

function headerName(line: string): string {
  const t = line
    .trim()
    .replace(/^[\s\-–—•·*>#]+/, '')
    .replace(/[:\s]+$/, '');
  return t.charAt(0).toLocaleUpperCase('es') + t.slice(1);
}

/** Convierte todo el texto en una o varias rutinas. Los títulos de día separan una rutina de otra. */
export function parseRoutineText(text: string): ParsedRoutine[] {
  const routines: ParsedRoutine[] = [];
  let current: ParsedRoutine | null = null;
  let table = false;

  for (const read of text.split(/\r?\n/)) {
    const line = withoutBars(read);
    if (!line) continue;
    if (isTableHead(line)) {
      table = true;
      continue;
    }
    if (isHeader(line)) {
      // Dos títulos seguidos ("Día 1" y abajo "Pecho y tríceps") se juntan en uno.
      if (current && current.items.length === 0) {
        // Un título genérico ("RUTINA") no aporta: se reemplaza.
        current.name = /^rutina\s*$/.test(plain(current.name))
          ? headerName(line)
          : `${current.name} - ${headerName(line)}`;
        for (const g of groupsInText(line)) if (!current.groups.includes(g)) current.groups.push(g);
      } else {
        current = { name: headerName(line), groups: groupsInText(line), items: [] };
        routines.push(current);
      }
      continue;
    }
    let item = parseLine(line);
    if (!item) continue;
    if (table && item.sets === null && (!item.reps || ONLY_TIME.test(line))) item = parseIncompleteRow(line, current?.items.at(-1)) ?? item;
    if (!current) {
      current = { name: '', groups: [], items: [] };
      routines.push(current);
    }
    current.items.push(item);
  }
  return routines.filter((r) => r.items.length > 0);
}

/**
 * Junta lo leído de varias fotos. Si son capturas de una misma pantalla que se fue bajando, el final de una se
 * repite al principio de la otra: queda una sola vez. `separate`: cada foto es un día distinto.
 */
export function joinPages(pages: string[], separate = false): string {
  const read = pages.map((p) => p.split(/\r?\n/).filter((l) => l.trim()));
  if (separate) return read.map((lines, i) => (lines.some(isHeader) ? lines : [`Día ${i + 1}`, ...lines]).join('\n')).join('\n\n');

  const nameOf = (line: string) => plain(parseLine(line)?.name ?? line).replace(/[^a-z0-9]/g, '');
  const out: string[] = [];
  for (const page of read) {
    const title = page.find(isHeader);
    const lines = title && nameOf(title) === nameOf(out.filter(isHeader).at(-1) ?? '') ? page.filter((l) => l !== title) : page;
    let repeated = Math.min(out.length, lines.length);
    while (repeated > 0 && !lines.slice(0, repeated).every((l, i) => nameOf(l) === nameOf(out[out.length - repeated + i]))) repeated--;
    // Lo que en una quedó cortado abajo ("Bird dog 3 series") en la otra puede verse entero.
    for (let i = 0; i < repeated; i++) {
      const at = out.length - repeated + i;
      if (!parseLine(out[at])?.reps && parseLine(lines[i])?.reps) out[at] = lines[i];
    }
    out.push(...lines.slice(repeated));
  }
  return out.join('\n');
}

/** Primer número de las repeticiones objetivo: "12-10-8" -> 12, "8 a 10" -> 8. */
export function firstReps(reps: string): number | null {
  const m = reps.match(/\d+/);
  return m ? Number(m[0]) : null;
}
