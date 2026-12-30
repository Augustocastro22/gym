// Ejercicios y combinaciones que la app trae cargados de entrada.
// Tienen id fijo ('seed-...', sale del nombre) para que, si se usa la app en dos celulares
// con la nube, no aparezcan duplicados. Por eso un nombre de esta lista no se cambia: se suma a `aka`.
// Casi todos llevan peso; los de peso corporal son los que aparecen en rutinas reales (30/12/2026).

import type { Equipment } from './equipment';
import type { Exercise, MuscleGroup } from './types';

interface CatalogExercise {
  name: string;
  /** Otros nombres del mismo ejercicio. Se comparan sin tildes ni mayúsculas. */
  aka?: string[];
  /** Dibujo: carpeta de Workout Guide, y archivo en public/ejercicios (ver scripts/exercise-art.mjs). */
  art?: string;
  /** Solo si no sale bien del nombre (ver guessEquipment). */
  equipment?: Equipment;
}

export interface CatalogEntry extends CatalogExercise {
  id: string;
  group: MuscleGroup;
  aka: string[];
}

const LIST: Record<Exclude<MuscleGroup, 'movilidad' | 'otro'>, CatalogExercise[]> = {
  pecho: [
    { name: 'Press banca con barra', art: 'bench-press', aka: ['Banco plano', 'Banco plano con barra', 'Pecho plano con barra', 'Press plano con barra', 'Press de banca', 'Press banca plano'] },
    { name: 'Press banca inclinado con barra', art: 'incline-bench-press', aka: ['Banco inclinado con barra', 'Pecho inclinado con barra', 'Press inclinado con barra'] },
    { name: 'Press banca declinado con barra', art: 'decline-bench-press', aka: ['Banco declinado con barra', 'Pecho declinado con barra', 'Press declinado con barra'] },
    { name: 'Press plano con mancuernas', art: 'dumbbell-bench-press', aka: ['Press banca con mancuernas', 'Banco plano con mancuernas', 'Pecho plano con mancuernas'] },
    { name: 'Press inclinado con mancuernas', art: 'incline-dumbbell-press', aka: ['Banco inclinado con mancuernas', 'Pecho inclinado con mancuernas'] },
    { name: 'Press declinado con mancuernas', art: 'decline-dumbbell-press', aka: ['Banco declinado con mancuernas', 'Pecho declinado con mancuernas'] },
    { name: 'Press inclinado Hammer', equipment: 'discos', aka: ['Inclinado Hammer', 'Hammer inclinado', 'Pecho inclinado Hammer'] },
    { name: 'Press banca en Smith', art: 'smith-machine-bench-press', aka: ['Press plano en Smith', 'Banco plano en Smith', 'Press banca en multipower'] },
    { name: 'Aperturas con mancuernas', art: 'dumbbell-fly', aka: ['Aperturas planas', 'Aperturas en banco plano', 'Aperturas de pecho con mancuernas'] },
    { name: 'Aperturas inclinadas con mancuernas', aka: ['Aperturas inclinadas', 'Aperturas en inclinado', 'Aperturas en banco inclinado'] },
    { name: 'Aperturas declinadas con mancuernas', aka: ['Aperturas declinadas', 'Aperturas en declinado', 'Aperturas en banco declinado'] },
    { name: 'Cruce de poleas', art: 'cable-fly', aka: ['Crossover', 'Poleas cruzadas', 'Cruces en polea', 'Aperturas en polea'] },
    { name: 'Peck deck', art: 'pec-deck', aka: ['Pec deck', 'Pec fly', 'Mariposa', 'Mariposa en máquina', 'Contractora', 'Contractora de pecho', 'Aperturas en máquina'] },
    { name: 'Press de pecho en máquina', art: 'machine-chest-press', aka: ['Pecho en máquina', 'Press en máquina'] },
    { name: 'Pullover con mancuerna' },
  ],
  espalda: [
    { name: 'Jalón al pecho', art: 'lat-pulldown', aka: ['Dorsalera', 'Dorsalera al pecho', 'Polea al pecho', 'Polea alta al pecho', 'Tirón al pecho', 'Jalón en polea', 'Jalón dorsal'] },
    { name: 'Jalón al pecho agarre cerrado', art: 'close-grip-lat-pulldown', aka: ['Dorsalera agarre cerrado', 'Polea al pecho agarre cerrado', 'Jalón con triángulo', 'Dorsalera con triángulo'] },
    { name: 'Jalón tras nuca', aka: ['Dorsalera tras nuca', 'Polea tras nuca'] },
    { name: 'Remo con barra', art: 'barbell-row', aka: ['Remo inclinado con barra'] },
    { name: 'Remo con mancuerna', art: 'one-arm-dumbbell-row', aka: ['Serrucho', 'Serrucho con mancuerna', 'Remo serrucho', 'Remo a una mano', 'Remo unilateral con mancuerna'] },
    { name: 'Remo con mancuernas en banco inclinado', art: 'chest-supported-row', aka: ['Doble serrucho', 'Doble serrucho en banco inclinado', 'Serrucho doble', 'Remo en banco inclinado', 'Remo con pecho apoyado'] },
    { name: 'Remo en polea baja', art: 'seated-row', aka: ['Remo bajo', 'Remo sentado', 'Remo sentado en polea', 'Remo en polea', 'Remo Gironda'] },
    { name: 'Remo en máquina', art: 'machine-row', aka: ['Remo sentado en máquina'] },
    { name: 'Remo Hammer', equipment: 'discos', aka: ['Remo Hammer prono', 'Remo Hammer neutro', 'Remo en Hammer', 'Hammer remo'] },
    { name: 'Remo con barra T', art: 't-bar-row', equipment: 'discos', aka: ['Remo T', 'Barra T'] },
    { name: 'Pullover en polea', art: 'straight-arm-pulldown', aka: ['Depresiones', 'Depresiones en polea', 'Depresión en polea', 'Pullover con soga', 'Jalón con brazos estirados', 'Jalón con brazos rectos'] },
    { name: 'Peso muerto', art: 'deadlift', aka: ['Peso muerto con barra', 'Peso muerto convencional'] },
    { name: 'Dominadas australianas', art: 'inverted-row', aka: ['Australianas', 'Remo invertido'] },
    { name: 'Espinales', art: 'superman', equipment: 'discos', aka: ['Espinales en el piso', 'Lumbares', 'Superman'] },
    { name: 'Espinales en banco', art: 'back-extension', equipment: 'discos', aka: ['Hiperextensiones', 'Lumbares en banco', 'Banco romano'] },
  ],
  hombros: [
    { name: 'Press militar con barra', art: 'overhead-press', aka: ['Press militar', 'Militar', 'Press de hombros con barra', 'Press frontal con barra'] },
    { name: 'Press de hombros con mancuernas', art: 'seated-dumbbell-press', aka: ['Press frontal con mancuernas', 'Press militar con mancuernas', 'Hombros con mancuernas'] },
    { name: 'Press Arnold', art: 'arnold-press', aka: ['Arnold'] },
    { name: 'Press de hombros en máquina', art: 'machine-shoulder-press', aka: ['Hombros en máquina', 'Press militar en máquina'] },
    { name: 'Vuelos laterales', art: 'lateral-raise', aka: ['Vuelos laterales con mancuernas', 'Elevaciones laterales', 'Elevaciones laterales con mancuernas', 'Laterales con mancuernas'] },
    { name: 'Vuelos laterales con rotación', aka: ['Elevaciones laterales con rotación'] },
    { name: 'Vuelos laterales en polea', art: 'cable-lateral-raise', aka: ['Elevaciones laterales en polea'] },
    { name: 'Vuelos laterales en máquina', art: 'machine-lateral-raise', aka: ['Elevaciones laterales en máquina'] },
    { name: 'Vuelos frontales', art: 'front-raise', aka: ['Vuelos frontales con mancuernas', 'Vuelo frontal alternado', 'Elevaciones frontales', 'Elevaciones frontales con mancuernas'] },
    { name: 'Vuelos frontales con disco', art: 'plate-front-raise', aka: ['Elevaciones frontales con disco'] },
    { name: 'Pájaros', art: 'bent-over-rear-delt-raise', aka: ['Vuelos posteriores', 'Vuelos posteriores con mancuernas', 'Posteriores con mancuernas', 'Elevaciones posteriores', 'Pájaros con mancuernas'] },
    { name: 'Pájaros en máquina', art: 'reverse-pec-deck', aka: ['Peck deck invertido', 'Mariposa invertida', 'Posteriores en máquina', 'Vuelos posteriores en máquina'] },
    { name: 'Remo al mentón', art: 'upright-row', aka: ['Remo al cuello', 'Remo vertical'] },
    { name: 'Face pull', art: 'face-pull', aka: ['Posteriores con soga', 'Posteriores en polea', 'Tirón a la cara', 'Jalón a la cara'] },
    { name: 'Encogimientos con mancuernas', art: 'dumbbell-shrug', aka: ['Encogimientos', 'Encogimientos de hombros', 'Trapecio con mancuernas', 'Trapecios con mancuernas'] },
    { name: 'Encogimientos con barra', art: 'shrug', aka: ['Trapecio con barra', 'Trapecios con barra'] },
  ],
  biceps: [
    { name: 'Curl con barra', art: 'drag-curl', aka: ['Bíceps con barra', 'Curl de bíceps con barra', 'Curl con barra recta'] },
    { name: 'Curl con barra Z', art: 'ez-bar-curl', aka: ['Curl con barra W', 'Curl W', 'Bíceps con barra W', 'Bíceps con barra Z'] },
    { name: 'Curl alternado con mancuernas', art: 'bicep-curl', aka: ['Curl con mancuernas', 'Bíceps alternado', 'Bíceps con mancuernas', 'Curl de bíceps con mancuernas'] },
    { name: 'Curl alternado en banco inclinado', art: 'incline-dumbbell-curl', aka: ['Alternado banco inclinado', 'Curl inclinado', 'Curl inclinado con mancuernas', 'Bíceps en banco inclinado'] },
    { name: 'Curl martillo', art: 'hammer-curl', aka: ['Martillo', 'Martillo con mancuernas', 'Bíceps martillo'] },
    { name: 'Curl martillo en polea con soga', art: 'rope-hammer-curl', aka: ['Curl con soga', 'Curl en polea con soga', 'Bíceps con soga'] },
    { name: 'Curl concentrado', art: 'concentration-curl', aka: ['Bíceps concentrado'] },
    { name: 'Curl en banco Scott', art: 'preacher-curl', aka: ['Banco Scott', 'Bíceps en banco Scott', 'Curl predicador', 'Predicador'] },
    { name: 'Curl en polea', art: 'cable-curl', aka: ['Curl en polea con barra', 'Bíceps en polea'] },
    { name: 'Curl invertido con barra', art: 'reverse-curl', aka: ['Curl invertido', 'Curl prono con barra'] },
  ],
  triceps: [
    { name: 'Tríceps en polea con soga', art: 'rope-tricep-pushdown', aka: ['Extensión con soga', 'Tríceps con soga', 'Extensión de tríceps con soga'] },
    { name: 'Tríceps en polea con barra', art: 'tricep-pushdown', aka: ['Extensión con barra', 'Tríceps con barra', 'Extensión de tríceps con barra'] },
    { name: 'Tríceps en polea tras nuca', art: 'overhead-tricep-extension', aka: ['Extensión con soga tras nuca', 'Extensión en polea tras nuca', 'Tríceps tras nuca con soga'] },
    { name: 'Press francés', art: 'skull-crusher', aka: ['Francés', 'Press francés con barra', 'Press francés con barra W', 'Press francés con W', 'Rompecráneos'] },
    { name: 'Press francés con mancuernas', art: 'dumbbell-skull-crusher', aka: ['Francés con mancuernas'] },
    { name: 'Extensión de tríceps con mancuerna', art: 'dumbbell-overhead-tricep-extension', aka: ['Copa', 'Copa a dos manos', 'Copa con mancuerna', 'Tríceps tras nuca con mancuerna', 'Extensión tras nuca con mancuerna'] },
    { name: 'Patada de tríceps', art: 'tricep-kickback', aka: ['Patada de tríceps con mancuerna', 'Patada con mancuerna'] },
    { name: 'Press banca agarre cerrado', art: 'close-grip-bench-press', aka: ['Press cerrado', 'Banco plano agarre cerrado'] },
  ],
  piernas: [
    { name: 'Sentadilla con barra', art: 'squat', aka: ['Sentadilla', 'Sentadilla libre'] },
    { name: 'Prensa', art: 'leg-press', aka: ['Prensa 45', 'Prensa de piernas', 'Prensa inclinada'] },
    { name: 'Sentadilla hack', art: 'hack-squat', aka: ['Hack', 'Máquina hack'] },
    { name: 'Sillón de cuádriceps', art: 'leg-extension', aka: ['Camilla de cuádriceps', 'Extensión de cuádriceps', 'Extensión de piernas', 'Cuádriceps en máquina'] },
    { name: 'Camilla de isquiotibiales', art: 'lying-leg-curl', aka: ['Camilla de isquios', 'Camilla de femorales', 'Camilla femoral', 'Curl femoral acostado', 'Isquiotibiales acostado'] },
    { name: 'Curl femoral sentado', art: 'seated-leg-curl', equipment: 'ladrillos', aka: ['Curl femoral', 'Isquiotibiales sentado', 'Isquios sentado', 'Sillón de isquiotibiales'] },
    { name: 'Peso muerto rumano', art: 'romanian-deadlift', aka: ['Rumano', 'Peso muerto rumano con barra'] },
    { name: 'Peso muerto rumano con mancuernas', art: 'dumbbell-romanian-deadlift', aka: ['Rumano con mancuernas'] },
    { name: 'Peso muerto sumo', art: 'sumo-deadlift' },
    { name: 'Estocadas con mancuernas', art: 'walking-lunge', aka: ['Estocadas', 'Zancadas', 'Zancadas con mancuernas', 'Estocadas caminando'] },
    { name: 'Sentadilla búlgara', art: 'bulgarian-split-squat', aka: ['Búlgaras', 'Estocada búlgara'] },
    { name: 'Sentadilla goblet', art: 'goblet-squat', equipment: 'mancuernas', aka: ['Goblet', 'Sentadilla copa', 'Sentadilla con mancuerna'] },
    { name: 'Sentadilla sumo con mancuerna', art: 'dumbbell-sumo-squat', aka: ['Sentadilla sumo'] },
    { name: 'Sentadilla al cajón', aka: ['Box squat', 'Sentadilla al banco', 'Sentadilla con cajón'] },
    { name: 'Sentadilla en Smith', art: 'smith-machine-squat', aka: ['Sentadilla en multipower'] },
    { name: 'Sentadilla frontal', art: 'front-squat', aka: ['Sentadilla frontal con barra'] },
    { name: 'Subidas al cajón con mancuernas', art: 'step-up', aka: ['Subidas al cajón', 'Subidas al banco', 'Step up'] },
    { name: 'Hip thrust', art: 'hip-thrust', aka: ['Empuje de cadera', 'Hip thrust con barra', 'Elevación de cadera con barra'] },
    { name: 'Patada de glúteo en máquina', art: 'machine-glute-kickback', aka: ['Glúteo en máquina', 'Glúteos en máquina', 'Patada de burro en máquina'] },
    { name: 'Patada de glúteo en polea', art: 'cable-kickback', aka: ['Glúteo en polea', 'Glúteos en polea', 'Patada de burro en polea'] },
    { name: 'Gemelos en máquina', art: 'standing-calf-raise', aka: ['Gemelos', 'Gemelos parado', 'Pantorrillas', 'Pantorrillas en máquina', 'Elevación de talones'] },
    { name: 'Gemelos sentado', art: 'seated-calf-raise', equipment: 'discos', aka: ['Máquina de coser', 'Gemelos sentado en máquina', 'Pantorrillas sentado', 'Sóleo'] },
    { name: 'Gemelos en prensa', art: 'leg-press-calf-raise', aka: ['Pantorrillas en prensa'] },
    { name: 'Aductores en máquina', art: 'hip-adduction-machine', aka: ['Aductores'] },
    { name: 'Abductores en máquina', art: 'hip-abduction-machine', aka: ['Abductores'] },
  ],
  abdominales: [
    { name: 'Crunch en polea', art: 'cable-crunch', aka: ['Abdominales en polea'] },
    { name: 'Crunch en máquina', aka: ['Abdominales en máquina'] },
    { name: 'Giros rusos con disco', art: 'weighted-russian-twist', aka: ['Giros rusos', 'Twist', 'Twist ruso', 'Russian twist'] },
    { name: 'Abdominales cortos', art: 'crunch', equipment: 'discos', aka: ['Crunch', 'Crunch en el piso'] },
    { name: 'Abdominales bisagra', art: 'v-up', equipment: 'discos', aka: ['Bisagra'] },
    { name: 'Abdominales acordeón', art: 'seated-knee-tuck', equipment: 'discos', aka: ['Acordeón'] },
    { name: 'Abdominales a una pierna', equipment: 'discos', aka: ['Abdominal a 1 pierna', 'Bisagra a una pierna'] },
    { name: 'Elevación de piernas colgado', art: 'hanging-leg-raise', equipment: 'discos', aka: ['Abdominales colgado', 'Abdominales colgados', 'Colgados'] },
    { name: 'Toque de talones', art: 'heel-tap', equipment: 'discos', aka: ['Toque de talón', 'Abdominales toque de talón'] },
    { name: 'Plancha', art: 'plank', equipment: 'discos', aka: ['Plancha ventral', 'Plancha abdominal', 'Plancha frontal'] },
    { name: 'Plancha lateral', art: 'side-plank', equipment: 'discos' },
    { name: 'Bird dog', art: 'bird-dog', equipment: 'discos', aka: ['Perro de caza'] },
    { name: 'Leñador en polea', art: 'cable-woodchop', aka: ['Leñador', 'Hachazos en polea'] },
  ],
};

const ids = new Map<string, string>();

/** Id de un ejercicio de la app según su nombre. También sirve para comparar nombres sin tildes ni mayúsculas. */
export function seedId(text: string): string {
  let id = ids.get(text);
  if (!id) ids.set(text, (id = `seed-${slug(text)}`));
  return id;
}

function slug(text: string): string {
  return text
    .toLocaleLowerCase('es')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export const CATALOG: CatalogEntry[] = (Object.entries(LIST) as [MuscleGroup, CatalogExercise[]][]).flatMap(([group, list]) =>
  list.map((e) => ({ ...e, id: seedId(e.name), group, aka: e.aka ?? [] })),
);

const BY_NAME = new Map<string, CatalogEntry>();
for (const e of CATALOG) for (const n of e.aka) BY_NAME.set(seedId(n), e);
for (const e of CATALOG) BY_NAME.set(e.id, e); // el nombre principal manda

/** Qué ejercicio de los que trae la app es: por su id o, si lo creó la persona, por el nombre. */
export function catalogOf(e: Pick<Exercise, 'id' | 'name'>): CatalogEntry | undefined {
  return (e.id.startsWith('seed-') ? BY_NAME.get(e.id) : undefined) ?? BY_NAME.get(seedId(e.name));
}

/** Los otros nombres de un ejercicio: los que se aprendieron en este celular y los que trae la app. */
export function otherNames(e: Pick<Exercise, 'id' | 'name' | 'aliases'>): string[] {
  const entry = catalogOf(e);
  const seen = new Set([seedId(e.name)]);
  return [...(e.aliases ?? []), ...(entry ? [entry.name, ...entry.aka] : [])].filter((n) => {
    const key = seedId(n);
    return !seen.has(key) && seen.add(key);
  });
}

/** Las combinaciones que se usan hoy (ver IDEA.md). */
export const DEFAULT_COMBOS: MuscleGroup[][] = [
  ['pecho', 'triceps'],
  ['espalda', 'biceps'],
  ['hombros', 'piernas'],
];
