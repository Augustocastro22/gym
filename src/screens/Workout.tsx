import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ExercisePicker } from '../components/ExercisePicker';
import { GroupChips } from '../components/GroupChips';
import { Sheet } from '../components/Sheet';
import { Stepper, parseNumber } from '../components/Stepper';
import {
  addSet,
  deleteSet,
  getWorkout,
  lastSessionSets,
  listExercises,
  setsForWorkout,
  updateWorkout,
} from '../data/db';
import { groupsLabel, type Exercise, type Workout, type WorkoutSet } from '../data/types';
import { formatShort } from '../lib/dates';
import { formatWeight, summarizeSets } from '../lib/stats';
import { back, go } from '../router';

export function WorkoutScreen({ id }: { id: string }) {
  const workout = useLiveQuery(() => getWorkout(id).then((w) => w ?? null), [id]);
  const sets = useLiveQuery(() => setsForWorkout(id), [id]);
  const exercises = useLiveQuery(listExercises);
  const [pending, setPending] = useState<string[]>([]); // agregados que todavía no tienen series
  const [active, setActive] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [editingGroups, setEditingGroups] = useState(false);

  if (workout === null) {
    return (
      <div className="screen">
        <p>No se encontró este entrenamiento.</p>
        <button className="secondary" onClick={() => go('/')}>
          Ir al inicio
        </button>
      </div>
    );
  }
  if (!workout || !sets || !exercises) return <div className="screen" />;

  // Ejercicios en el orden en que se hizo la primera serie, y después los recién agregados.
  const order: string[] = [];
  for (const s of sets) if (!order.includes(s.exerciseId)) order.push(s.exerciseId);
  for (const p of pending) if (!order.includes(p)) order.push(p);
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const current = active ?? order[order.length - 1] ?? null;

  function pick(e: Exercise) {
    setPending((p) => [...p, e.id]);
    setActive(e.id);
    setPicking(false);
  }

  return (
    <div className="screen workout">
      <header className="top">
        <button className="icon-button" onClick={() => back('/')} aria-label="Volver">
          ←
        </button>
        <div className="top-title">
          <h1>{groupsLabel(workout.groups)}</h1>
          <span className="muted small">{formatShort(workout.date)}</span>
        </div>
        <button className="link" onClick={() => setEditingGroups(true)}>
          Cambiar
        </button>
      </header>

      {order.length === 0 && <p className="muted empty">Agregá el primer ejercicio para empezar.</p>}

      {order.map((exerciseId) => {
        const exercise = byId.get(exerciseId);
        if (!exercise) return null;
        return (
          <ExerciseBlock
            key={exerciseId}
            workout={workout}
            exercise={exercise}
            sets={sets.filter((s) => s.exerciseId === exerciseId).sort((a, b) => a.order - b.order)}
            expanded={current === exerciseId}
            onToggle={() => setActive(current === exerciseId ? '' : exerciseId)}
          />
        );
      })}

      <button className="secondary big" onClick={() => setPicking(true)}>
        + Agregar ejercicio
      </button>

      <NoteField workout={workout} />

      <button className="primary big" onClick={() => go('/')}>
        Terminar
      </button>

      {picking && (
        <ExercisePicker groups={workout.groups} exclude={order} onPick={pick} onClose={() => setPicking(false)} />
      )}

      {editingGroups && (
        <Sheet title="¿Qué entrenás hoy?" onClose={() => setEditingGroups(false)}>
          <GroupChips value={workout.groups} onChange={(groups) => updateWorkout(workout.id, { groups })} />
          <button className="primary big" onClick={() => setEditingGroups(false)}>
            Listo
          </button>
        </Sheet>
      )}
    </div>
  );
}

function ExerciseBlock({
  workout,
  exercise,
  sets,
  expanded,
  onToggle,
}: {
  workout: Workout;
  exercise: Exercise;
  sets: WorkoutSet[];
  expanded: boolean;
  onToggle: () => void;
}) {
  const last = useLiveQuery(() => lastSessionSets(exercise.id, workout.date), [exercise.id, workout.date]);
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('10');
  const [saving, setSaving] = useState(false);
  const touched = useRef(false);

  // Completa con la serie anterior de hoy, o con la primera de la última vez.
  const prev = sets[sets.length - 1] ?? last?.[0];
  useEffect(() => {
    if (touched.current || !prev) return;
    setWeight(formatWeight(prev.weight));
    setReps(String(prev.reps));
  }, [prev?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const w = parseNumber(weight);
  const r = parseNumber(reps);
  const valid = w !== null && w >= 0 && r !== null && r >= 1 && Number.isInteger(r);

  async function save() {
    if (w === null || r === null || !valid || saving) return;
    setSaving(true);
    try {
      await addSet(workout, exercise.id, w, r);
      touched.current = false;
      navigator.vibrate?.(30);
    } finally {
      setSaving(false);
    }
  }

  async function remove(s: WorkoutSet) {
    if (confirm(`¿Borrar la serie ${s.order} (${formatWeight(s.weight)} kg × ${s.reps})?`)) await deleteSet(s.id);
  }

  const edit = (setter: (v: string) => void) => (v: string) => {
    touched.current = true;
    setter(v);
  };

  return (
    <section className={`card exercise ${expanded ? 'expanded' : ''}`}>
      <button className="exercise-head" onClick={onToggle} aria-expanded={expanded}>
        <span>
          <strong>{exercise.name}</strong>
          {!expanded && sets.length > 0 && <span className="muted small block">{summarizeSets(sets)}</span>}
        </span>
        <span className="badge">{sets.length} {sets.length === 1 ? 'serie' : 'series'}</span>
      </button>

      {expanded && (
        <>
          {last && last.length > 0 && (
            <p className="last-time small">
              La última vez ({formatShort(last[0].date)}): <strong>{summarizeSets(last)}</strong>
            </p>
          )}

          {sets.length > 0 && (
            <ol className="sets">
              {sets.map((s) => (
                <li key={s.id}>
                  <span className="set-num">{s.order}</span>
                  <span className="set-value">
                    {formatWeight(s.weight)} kg × {s.reps}
                  </span>
                  <button className="icon-button small" onClick={() => remove(s)} aria-label={`Borrar serie ${s.order}`}>
                    ✕
                  </button>
                </li>
              ))}
            </ol>
          )}

          <div className="editor">
            <Stepper label={/mancuerna/i.test(exercise.name) ? 'Peso de una mancuerna' : 'Peso'} value={weight} onChange={edit(setWeight)} step={2.5} unit="kg" decimal />
            <Stepper label="Repeticiones" value={reps} onChange={edit(setReps)} step={1} />
          </div>
          <button className="primary big" onClick={save} disabled={!valid || saving}>
            Guardar serie {sets.length + 1}
          </button>
        </>
      )}
    </section>
  );
}

function NoteField({ workout }: { workout: Workout }) {
  const [note, setNote] = useState(workout.note);
  return (
    <label className="note">
      <span className="muted small">Nota (opcional)</span>
      <textarea
        rows={2}
        placeholder="Por ejemplo: dormí poco, me dolía el hombro…"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        onBlur={() => note !== workout.note && updateWorkout(workout.id, { note })}
      />
    </label>
  );
}
