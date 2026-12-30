import { useRef, useState } from 'react';
import { RoutineForm, toRoutineDraft, type Draft } from '../components/RoutineForm';
import { createPlan, learnName, listExercises } from '../data/db';
import { daysLabel } from '../data/plans';
import { sortGroups, type Exercise, type MuscleGroup } from '../data/types';
import { newId } from '../lib/ids';
import { guessGroup, matchExercise } from '../lib/matchExercise';
import { DocumentError, readDocument } from '../lib/docx';
import { isHeader, joinPages, parseRoutineText } from '../lib/routineText';
import { back, go } from '../router';

type Step =
  | { name: 'choose' }
  | { name: 'reading'; fraction: number; label: string }
  | { name: 'review'; text: string; drafts: Draft[]; pages: string[] };

/** Convierte el texto en los días de una rutina para revisar, reconociendo los ejercicios que ya existen. */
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

/** Con varios días, a los que no tienen título se los numera. */
const nameDays = (drafts: Draft[]) =>
  drafts.length > 1 ? drafts.map((d, i) => (d.name.trim() ? d : { ...d, name: `Día ${i + 1}` })) : drafts;

export function ImportRoutine() {
  const [step, setStep] = useState<Step>({ name: 'choose' });
  const [pasted, setPasted] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState<Draft[]>([]); // días ya revisados, si se está sumando otro
  const photoInput = useRef<HTMLInputElement>(null);
  const docInput = useRef<HTMLInputElement>(null);

  async function interpret(text: string, pages: string[] = []) {
    const list = await listExercises();
    setStep({ name: 'review', text, pages, drafts: nameDays([...ready, ...toDrafts(text, list)]) });
  }

  function addDays(drafts: Draft[]) {
    setReady(drafts);
    setPasted('');
    setStep({ name: 'choose' });
    window.scrollTo(0, 0);
  }

  async function readDoc(file: File) {
    setError(null);
    try {
      await interpret(await readDocument(file));
    } catch (e) {
      setError(e instanceof DocumentError ? e.message : 'No se pudo leer el documento. Probá con otro, o copiá el texto y pegalo.');
    }
  }

  async function readPhotos(files: File[]) {
    setError(null);
    setStep({ name: 'reading', fraction: 0, label: 'Preparando el lector…' });
    try {
      const { readImages } = await import('../lib/ocr');
      const pages = await readImages(files, (fraction, label) => setStep({ name: 'reading', fraction, label }));
      await interpret(joinPages(pages), pages);
    } catch (e) {
      console.error(e);
      setError(
        navigator.onLine
          ? `No se ${files.length > 1 ? 'pudieron leer las fotos' : 'pudo leer la foto'}. Probá con otra, o pegá el texto.`
          : 'La primera vez el lector necesita internet para descargarse. Conectate y probá de nuevo.',
      );
      setStep({ name: 'choose' });
    }
  }

  async function saveAll() {
    if (step.name !== 'review') return;
    const toSave = step.drafts.map(toRoutineDraft).filter((d) => d.items.length > 0);
    const ids = (await createPlan(toSave)).map((d) => d.id);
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
          <h1>{step.name === 'choose' && ready.length > 0 ? 'Sumar otro día' : 'Cargar rutina'}</h1>
        </div>
      </header>

      {step.name === 'choose' && (
        <>
          <section className="card">
            <p>
              Sacale una foto a la rutina, o elegí una o varias imágenes. Se leen en el celular: no se suben a ningún
              lado.
            </p>
            <p className="muted small">
              Si son varias, elegilas en orden. También pueden ser capturas de otra app. Con letra a mano puede leer mal
              algunos renglones: después vas a poder corregirlos.
            </p>
            <button className="primary big" onClick={() => photoInput.current?.click()}>
              Sacar o elegir fotos
            </button>
            <input
              ref={photoInput}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                const files = [...(e.target.files ?? [])];
                e.target.value = '';
                if (files.length > 0) void readPhotos(files);
              }}
            />
            <button className="secondary big" onClick={() => docInput.current?.click()}>
              Elegir un documento de Word
            </button>
            <input
              ref={docInput}
              type="file"
              accept=".docx,.txt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void readDoc(f);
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
          {ready.length > 0 && (
            <button className="link" onClick={() => setStep({ name: 'review', text: '', pages: [], drafts: ready })}>
              Volver a los días que ya cargué
            </button>
          )}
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
          onSeparate={() => interpret(joinPages(step.pages, true))}
          onAddDays={() => addDays(step.drafts)}
          onSave={saveAll}
          onRestart={() => addDays(ready)}
        />
      )}
    </div>
  );
}

function Review({
  step,
  onChange,
  onReinterpret,
  onSeparate,
  onAddDays,
  onSave,
  onRestart,
}: {
  step: Extract<Step, { name: 'review' }>;
  onChange: (drafts: Draft[]) => void;
  onReinterpret: (text: string) => void;
  onSeparate: () => void;
  onAddDays: () => void;
  onSave: () => void;
  onRestart: () => void;
}) {
  const [text, setText] = useState(step.text);
  const { drafts, pages } = step;
  // Sin títulos de día no se sabe si son partes de un mismo día (capturas de una pantalla larga) o uno por foto.
  const unclear = pages.length > 1 && !pages.some((p) => p.split('\n').some(isHeader));
  const unresolved = drafts.reduce((n, d) => n + d.items.filter((i) => !i.exerciseId).length, 0);
  const savable = drafts.filter((d) => d.items.some((i) => i.exerciseId)).length;

  return (
    <>
      {step.text && <details className="card">
        <summary>Texto leído (tocá para corregirlo)</summary>
        <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="secondary" onClick={() => onReinterpret(text)}>
          Volver a interpretar
        </button>
      </details>}

      {unclear && drafts.length > 0 && (
        <section className="message stack">
          <span>Junté las {pages.length} fotos en un solo día.</span>
          <button className="link" onClick={onSeparate}>
            Cada foto es un día distinto
          </button>
        </section>
      )}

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
          Encontré una rutina de {daysLabel(drafts.length)}. Revisá cada renglón
          {unresolved > 0 &&
            `: ${unresolved} ${unresolved === 1 ? 'no se reconoció' : 'no se reconocieron'}. Tocalos para elegir o crear el ejercicio; si quedan sin elegir, no se guardan`}
          .
        </p>
      )}

      {drafts.map((d, i) => (
        <section key={d.key} className="import-routine">
          <div className="row-between">
            <h2 className="section-title">
              Día {i + 1} de {drafts.length}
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
        <button className="secondary big" onClick={onAddDays}>
          + Sumar otro día desde fotos o texto
        </button>
      )}
      {drafts.length > 0 && (
        <button className="primary big" onClick={onSave} disabled={savable === 0}>
          Guardar rutina{savable > 1 && ` de ${daysLabel(savable)}`}
        </button>
      )}
    </>
  );
}
