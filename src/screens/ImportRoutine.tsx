import { useRef, useState } from 'react';
import { RoutineForm, toRoutineDraft, type Draft } from '../components/RoutineForm';
import { createRoutine, learnName, listExercises } from '../data/db';
import { sortGroups, type Exercise, type MuscleGroup } from '../data/types';
import { newId } from '../lib/ids';
import { guessGroup, matchExercise } from '../lib/matchExercise';
import { parseRoutineText } from '../lib/routineText';
import { back, go } from '../router';

type Step =
  | { name: 'choose' }
  | { name: 'reading'; fraction: number; label: string }
  | { name: 'review'; text: string; drafts: Draft[] };

/** Convierte el texto en rutinas para revisar, reconociendo los ejercicios que ya existen. */
function toDrafts(text: string, exercises: Exercise[]): Draft[] {
  return parseRoutineText(text).map((r) => {
    const items = r.items.map((item) => {
      const match = matchExercise(item.name, exercises);
      return {
        key: newId(),
        exerciseId: match?.id ?? null,
        readName: item.name,
        raw: item.raw,
        guessGroup: guessGroup(item.name, r.groups[0] ?? 'otro'),
        sets: item.sets,
        reps: item.reps,
      };
    });
    // Sin músculos en el título, se toman los de los ejercicios reconocidos.
    const groups: MuscleGroup[] =
      r.groups.length > 0
        ? r.groups
        : sortGroups(
            items
              .map((i) => exercises.find((e) => e.id === i.exerciseId)?.group)
              .filter((g): g is MuscleGroup => !!g && g !== 'otro'),
          );
    return { key: newId(), name: r.name, groups, items };
  });
}

export function ImportRoutine() {
  const [step, setStep] = useState<Step>({ name: 'choose' });
  const [pasted, setPasted] = useState('');
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  async function interpret(text: string) {
    const list = await listExercises();
    setStep({ name: 'review', text, drafts: toDrafts(text, list) });
  }

  async function readPhoto(file: File) {
    setError(null);
    setStep({ name: 'reading', fraction: 0, label: 'Preparando el lector…' });
    try {
      const { readImageText } = await import('../lib/ocr');
      const text = await readImageText(file, (fraction, label) => setStep({ name: 'reading', fraction, label }));
      await interpret(text);
    } catch (e) {
      console.error(e);
      setError(
        navigator.onLine
          ? 'No se pudo leer la foto. Probá con otra, o pegá el texto.'
          : 'La primera vez el lector necesita internet para descargarse. Conectate y probá de nuevo.',
      );
      setStep({ name: 'choose' });
    }
  }

  async function saveAll() {
    if (step.name !== 'review') return;
    const toSave = step.drafts.map(toRoutineDraft).filter((d) => d.items.length > 0);
    const ids: string[] = [];
    for (const d of toSave) ids.push((await createRoutine(d)).id);
    // Si se eligió a mano a qué ejercicio corresponde un renglón, la próxima se reconoce solo.
    for (const i of step.drafts.flatMap((d) => d.items)) if (i.exerciseId && i.readName) await learnName(i.exerciseId, i.readName);
    go(`/rutinas/${ids.join(',')}`); // ahí se ofrece compartirlas
  }

  return (
    <div className="screen">
      <header className="top">
        <button className="icon-button" onClick={() => back('/rutinas')} aria-label="Volver">
          ←
        </button>
        <div className="top-title">
          <h1>Cargar rutina</h1>
        </div>
      </header>

      {step.name === 'choose' && (
        <>
          <section className="card">
            <p>
              Sacale una foto a la rutina o elegí una imagen. Se lee en el celular: la foto no se sube a ningún lado.
            </p>
            <p className="muted small">
              Funciona mejor con letra clara, buena luz y la hoja derecha. Con letra a mano puede leer mal algunos
              renglones: después vas a poder corregirlos.
            </p>
            <button className="primary big" onClick={() => fileInput.current?.click()}>
              Sacar o elegir foto
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) readPhoto(f);
                e.target.value = '';
              }}
            />
          </section>

          <section className="card">
            <p>O pegá el texto de la rutina, por ejemplo si te la mandaron por WhatsApp. Un ejercicio por renglón:</p>
            <textarea
              rows={7}
              value={pasted}
              onChange={(e) => setPasted(e.target.value)}
              placeholder={'Día 1 - Pecho y tríceps\nPress banca 4x10\nAperturas con mancuernas 3x12\nTríceps polea 4x12-10-8-6'}
            />
            <button className="secondary big" onClick={() => interpret(pasted)} disabled={!pasted.trim()}>
              Leer texto
            </button>
          </section>

          {error && <p className="message error">{error}</p>}
        </>
      )}

      {step.name === 'reading' && (
        <section className="card">
          <p>{step.label}</p>
          <div className="progress">
            <div className="progress-fill" style={{ width: `${Math.round(step.fraction * 100)}%` }} />
          </div>
        </section>
      )}

      {step.name === 'review' && (
        <Review
          step={step}
          onChange={(drafts) => setStep({ ...step, drafts })}
          onReinterpret={(text) => interpret(text)}
          onSave={saveAll}
          onRestart={() => setStep({ name: 'choose' })}
        />
      )}
    </div>
  );
}

function Review({
  step,
  onChange,
  onReinterpret,
  onSave,
  onRestart,
}: {
  step: Extract<Step, { name: 'review' }>;
  onChange: (drafts: Draft[]) => void;
  onReinterpret: (text: string) => void;
  onSave: () => void;
  onRestart: () => void;
}) {
  const [text, setText] = useState(step.text);
  const { drafts } = step;
  const unresolved = drafts.reduce((n, d) => n + d.items.filter((i) => !i.exerciseId).length, 0);
  const savable = drafts.filter((d) => d.items.some((i) => i.exerciseId)).length;

  return (
    <>
      <details className="card">
        <summary>Texto leído (tocá para corregirlo)</summary>
        <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="secondary" onClick={() => onReinterpret(text)}>
          Volver a interpretar
        </button>
      </details>

      {drafts.length === 0 ? (
        <section className="card">
          <p>No encontré ejercicios en el texto.</p>
          <p className="muted small">Corregí el texto leído de arriba, o probá con otra foto.</p>
          <button className="secondary" onClick={onRestart}>
            Probar de nuevo
          </button>
        </section>
      ) : (
        <p className="muted small">
          Encontré {drafts.length} {drafts.length === 1 ? 'rutina' : 'rutinas'}. Revisá cada renglón
          {unresolved > 0 &&
            `: ${unresolved} ${unresolved === 1 ? 'no se reconoció' : 'no se reconocieron'}. Tocalos para elegir o crear el ejercicio; si quedan sin elegir, no se guardan`}
          .
        </p>
      )}

      {drafts.map((d, i) => (
        <section key={d.key} className="import-routine">
          <div className="row-between">
            <h2 className="section-title">
              Rutina {i + 1} de {drafts.length}
            </h2>
            <button className="link danger small" onClick={() => onChange(drafts.filter((x) => x.key !== d.key))}>
              Descartar
            </button>
          </div>
          <RoutineForm
            draft={d}
            onChange={(next) => onChange(drafts.map((x) => (x.key === d.key ? next : x)))}
          />
        </section>
      ))}

      {drafts.length > 0 && (
        <button className="primary big" onClick={onSave} disabled={savable === 0}>
          Guardar {savable === 1 ? 'rutina' : `${savable} rutinas`}
        </button>
      )}
    </>
  );
}
