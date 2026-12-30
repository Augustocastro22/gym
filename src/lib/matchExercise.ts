// Busca, entre los ejercicios guardados, el que corresponde a un nombre leído de una rutina.
// Entiende abreviaturas comunes ("c/ manc", "press bca") y errores chicos de lectura ("Prcss").

import { MOBILITY } from '../data/equipment';
import { CATALOG, catalogOf, otherNames, seedId, type CatalogEntry } from '../data/defaults';
import type { MuscleGroup } from '../data/types';
import { plain } from './routineText';

interface Candidate {
  id: string;
  name: string;
  group: MuscleGroup;
  aliases?: string[];
}

const ABBREVIATIONS: Record<string, string> = {
  bca: 'banca',
  bco: 'banco',
  inc: 'inclinado',
  incl: 'inclinado',
  dec: 'declinado',
  decl: 'declinado',
  alt: 'alternado',
  alter: 'alternado',
  altern: 'alternado',
  manc: 'mancuerna',
  mancs: 'mancuerna',
  mancu: 'mancuerna',
  mc: 'mancuerna',
  maq: 'maquina',
  ext: 'extension',
  tri: 'triceps',
  bi: 'biceps',
  lat: 'lateral',
  vuelo: 'vuelos',
  sent: 'sentadilla',
  isquios: 'isquiotibiales',
  isquio: 'isquiotibiales',
  cuads: 'cuadriceps',
  cuadri: 'cuadriceps',
  abd: 'abdominales',
  pm: 'peso muerto',
  militar: 'militar',
  frances: 'frances',
  z: 'z',
};
const STOPWORDS = new Set(['de', 'del', 'con', 'en', 'la', 'el', 'al', 'a', 'los', 'las', 'y', 'para', 'p', 'c']);

/** Palabras clave de un nombre: sin tildes, sin palabras de relleno, abreviaturas expandidas y en singular. */
export function keywords(name: string): string[] {
  let words = known.get(name);
  if (!words) known.set(name, (words = splitKeywords(name)));
  return words;
}

// Al leer una rutina se compara cada renglón con todos los nombres: no se separan de nuevo cada vez.
const known = new Map<string, string[]>();

function splitKeywords(name: string): string[] {
  const text = plain(name).replace(/\bc\//g, 'con ').replace(/\bp\//g, 'para ');
  const words = text.split(/[^a-z0-9]+/).filter(Boolean);
  const out: string[] = [];
  for (const w of words) {
    const expanded = (ABBREVIATIONS[w] ?? w).split(' ');
    for (const e of expanded) {
      if (STOPWORDS.has(e)) continue;
      // singular simple: "laterales" -> "lateral", "mancuernas" -> "mancuerna"
      let s = e;
      if (s.length > 5 && s.endsWith('es') && !s.endsWith('ces')) s = s.slice(0, -2);
      else if (s.length > 4 && s.endsWith('s')) s = s.slice(0, -1);
      out.push(s);
    }
  }
  return out;
}

function levenshtein(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length];
}

function similarWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length < 4 || b.length < 4) return false;
  // "lateral" y "laterales", o un error de una letra en palabras largas
  if (a.startsWith(b) || b.startsWith(a)) return Math.min(a.length, b.length) >= 5;
  const longest = Math.max(a.length, b.length);
  if (Math.abs(a.length - b.length) > longest * 0.25) return false; // ni contando solo las letras de más
  return 1 - levenshtein(a, b) / longest >= 0.75;
}

/** Parecido entre dos nombres, de 0 a 1. */
export function similarity(a: string, b: string): number {
  const x = keywords(a);
  const y = keywords(b);
  if (x.length === 0 || y.length === 0) return 0;
  const used = new Set<number>();
  let matches = 0;
  for (const w of x) {
    const j = y.findIndex((v, k) => !used.has(k) && similarWord(w, v));
    if (j >= 0) {
      used.add(j);
      matches++;
    }
  }
  return (2 * matches) / (x.length + y.length);
}

// Para desempatar, los ejercicios más comunes van primero (el orden de la lista inicial).
const COMMON = CATALOG.map((e) => plain(e.name));
const commonness = (name: string) => {
  const i = COMMON.indexOf(plain(name));
  return i < 0 ? COMMON.length : i;
};

export const MATCH_THRESHOLD = 0.6;
// Los otros nombres suelen ser cortos ("copa", "serrucho"): se les pide más parecido para no confundir.
const ALIAS_THRESHOLD = 0.8;

/** Si el nombre es exactamente uno de los del ejercicio. Lo que enseñó la persona manda; después, el principal. */
function exactness(key: string, e: Candidate): number {
  if (e.aliases?.some((a) => seedId(a) === key)) return 3;
  if (seedId(e.name) === key) return 2;
  return otherNames(e).some((a) => seedId(a) === key) ? 1 : 0;
}

/** Parecido entre lo que se leyó y un ejercicio, por su nombre o por cualquiera de los otros. */
function likeness(name: string, e: Candidate): number {
  const byAlias = Math.max(0, ...otherNames(e).map((a) => similarity(name, a)));
  return Math.max(similarity(name, e.name), byAlias >= ALIAS_THRESHOLD ? byAlias : 0);
}

/** El ejercicio con ese nombre, o el más parecido si se parece lo suficiente. */
export function matchExercise<T extends Candidate>(name: string, exercises: T[]): T | null {
  const key = seedId(name);
  return best(exercises, (e) => exactness(key, e), 1) ?? best(exercises, (e) => likeness(name, e), MATCH_THRESHOLD);
}

function best<T extends Candidate>(exercises: T[], score: (e: T) => number, min: number): T | null {
  let found: T | null = null;
  let top = 0;
  for (const e of exercises) {
    const s = score(e);
    if (s > top + 1e-9 || (Math.abs(s - top) < 1e-9 && found && commonness(e.name) < commonness(found.name))) {
      found = e;
      top = s;
    }
  }
  return top >= min ? found : null;
}

/**
 * Para un ejercicio creado por la persona: cuál de los que trae la app es, si es el mismo con otro nombre
 * ("Depresiones") o mal escrito ("Remmo Hammer"). Nada si ya se llama igual.
 */
export function betterName(e: Candidate): CatalogEntry | null {
  if (e.id.startsWith('seed-')) return null;
  const entry = catalogOf(e) ?? CATALOG.find((c) => similarity(e.name, c.name) > 0.999);
  return entry && entry.id !== seedId(e.name) ? entry : null;
}

const GROUP_HINTS: [RegExp, MuscleGroup][] = [
  [MOBILITY, 'movilidad'],
  [/curl|biceps|martillo|scott|predicador/, 'biceps'],
  [/triceps|frances|patada|copa|fondos/, 'triceps'],
  [/remo|jalon|dorsal|pullover|dominada|espalda|peso muerto(?! rumano)/, 'espalda'],
  [/vuelo|militar|arnold|hombro|elevacion|pajaro|face pull|encogimiento|trapecio|menton/, 'hombros'],
  [/sentadilla|prensa|sillon|camilla|estocada|zancada|gemelo|pantorrilla|hip thrust|gluteo|aductor|abductor|cuadriceps|isquio|femoral|rumano|bulgara|pierna/, 'piernas'],
  [/crunch|abdominal|plancha|giro|oblicuo|abs\b/, 'abdominales'],
  [/press|apertura|cruce|pec|pecho|banca/, 'pecho'],
];

/** Grupo muscular probable de un ejercicio nuevo, por su nombre. */
export function guessGroup(name: string, fallback: MuscleGroup = 'otro'): MuscleGroup {
  const p = plain(name);
  for (const [re, g] of GROUP_HINTS) if (re.test(p)) return g;
  return fallback;
}
