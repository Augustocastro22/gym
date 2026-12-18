// Convierte el texto de una rutina (leído de una foto, o pegado) en rutinas con ejercicios y objetivos.
// Ejemplos de renglones que entiende:
//   "Press banca 4x10"            "4 x 12 curl alternado"
//   "Remo con barra 4x12-10-8-6"  "Vuelos laterales 3 series de 15"
//   "Sentadilla 4 x 8 a 10"       "Día 2 - Espalda y bíceps"  (empieza otra rutina)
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

// series x repeticiones: "4x10", "4 x 12-10-8-6", "3x8 a 10", "4x(12/10/8)"
const SETS_X_REPS = new RegExp(
  `(?<![A-Za-zÀ-ÿ0-9])(${D}{1,2})\\s*[xX×*]\\s*\\(?\\s*(${D}{1,3}(?:\\s*(?:[-/,]|a)\\s*${D}{1,3})*)\\s*\\)?(?![A-Za-zÀ-ÿ0-9])`,
);
// "3 series de 12", "4 series x 10", "4 sets de 8"
const SETS_OF_REPS = new RegExp(
  `(?<![A-Za-zÀ-ÿ0-9])(${D}{1,2})\\s*(?:series?|sets?)\\s*(?:de|x|×)?\\s*(${D}{1,3}(?:\\s*(?:[-/,]|a)\\s*${D}{1,3})*)?`,
  'i',
);
// solo repeticiones: "x 20", "20 reps", "15 repeticiones"
const ONLY_REPS = new RegExp(`(?:(?<![A-Za-zÀ-ÿ0-9])[xX×]\\s*(${D}{1,3})(?![A-Za-zÀ-ÿ0-9])|(${D}{1,3})\\s*(?:reps?|repeticiones)\\b)`, 'i');

function cleanReps(s: string | undefined): string {
  if (!s) return '';
  return fixDigits(s)
    .replace(/\s*([-/,])\s*/g, '-')
    .replace(/\s+a\s+/g, ' a ')
    .trim();
}

function cleanName(s: string): string {
  return s
    .replace(/\b(series?|sets?|reps?|repeticiones|de)\s*$/i, '')
    .replace(/^[\s\-–—•·*>:.,;)]+|[\s\-–—•·*>:.,;(]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Separa un renglón en nombre del ejercicio y objetivo. */
export function parseLine(line: string): ParsedItem | null {
  const raw = line.trim();
  // Viñetas y numeración: "- ", "• ", "1. ", "2) "
  const text = raw.replace(/^[\s\-–—•·*>]+/, '').replace(/^\d{1,2}\s*[.)]\s+/, '');
  if ((text.match(/[A-Za-zÀ-ÿ]/g) ?? []).length < 3) return null;

  let sets: number | null = null;
  let reps = '';
  let name = text;

  const a = text.match(SETS_X_REPS);
  const b = a ? null : text.match(SETS_OF_REPS);
  const c = a || b ? null : text.match(ONLY_REPS);
  if (a) {
    sets = Number(fixDigits(a[1]));
    reps = cleanReps(a[2]);
    name = text.replace(a[0], ' ');
  } else if (b) {
    sets = Number(fixDigits(b[1]));
    reps = cleanReps(b[2]);
    name = text.replace(b[0], ' ');
  } else if (c) {
    reps = cleanReps(c[1] ?? c[2]);
    name = text.replace(c[0], ' ');
  }

  name = cleanName(name);
  if ((name.match(/[A-Za-zÀ-ÿ]/g) ?? []).length < 3) return null;
  if (sets !== null && (sets < 1 || sets > 20)) sets = null;
  return { raw, name, sets, reps };
}

/** ¿El renglón es un título de día ("Día 1", "Lunes", "Pecho y tríceps:") y no un ejercicio? */
export function isHeader(line: string): boolean {
  const text = line.trim().replace(/^[\s\-–—•·*>#]+/, '');
  const p = plain(text);
  if (SETS_X_REPS.test(text) || SETS_OF_REPS.test(text)) return false;
  if (/^(dia|rutina|semana)\s*[0-9a-z]?\b/.test(p) || WEEKDAYS.test(p)) return true;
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

  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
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
    const item = parseLine(line);
    if (!item) continue;
    if (!current) {
      current = { name: '', groups: [], items: [] };
      routines.push(current);
    }
    current.items.push(item);
  }
  return routines.filter((r) => r.items.length > 0);
}

/** Primer número de las repeticiones objetivo: "12-10-8" -> 12, "8 a 10" -> 8. */
export function firstReps(reps: string): number | null {
  const m = reps.match(/\d+/);
  return m ? Number(m[0]) : null;
}
