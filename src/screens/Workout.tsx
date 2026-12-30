import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { EquipmentSheet } from '../components/EquipmentSheet';
import { ExercisePicker } from '../components/ExercisePicker';
import { GroupChips } from '../components/GroupChips';
import { RestPicker, useRestSeconds } from '../components/RestPicker';
import { RestTimer } from '../components/RestTimer';
import { SetTable, type Cell } from '../components/SetTable';
import { Sheet } from '../components/Sheet';
import { getRoutine, getWorkout, listExercises, setsForWorkout, updateWorkout } from '../data/db';
import { groupsLabel, type Exercise, type RoutineItem, type Workout } from '../data/types';
import { formatRest, formatShort, isLive } from '../lib/dates';
import { groupBlocks, nextExercise, nextInSuperset } from '../lib/setRows';
import { useWakeLock } from '../lib/useWakeLock';
import { back, go } from '../router';

type Panel = { kind: 'add' | 'groups' | 'rest' } | { kind: 'menu' | 'equipment' | 'superset'; exercise: Exercise };

const scrollToExercise = (id: string) =>
  // Después de que se vaya el teclado y se pinte la serie.
  window.setTimeout(() => document.getElementById(`ej-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);

export function WorkoutScreen({ id }: { id: string }) {
  const workout = useLiveQuery(() => getWorkout(id).then((w) => w ?? null), [id]);
  const sets = useLiveQuery(() => setsForWorkout(id), [id]);
  const exercises = useLiveQuery(listExercises);
  const routine = useLiveQuery(
    () => (workout?.routineId ? getRoutine(workout.routineId).then((r) => r ?? null) : null),
    [workout?.routineId],
  );
  const restSeconds = useRestSeconds();
  const [added, setAdded] = useState<string[]>([]); // agregados que todavía no tienen series
  const [cell, setCell] = useState<Cell | null>(null);
  const [focus, setFocus] = useState<string | null>(null); // ejercicio que toca, si no es el primero sin terminar
  const [panel, setPanel] = useState<Panel | null>(null);
  const [restEnd, setRestEnd] = useState<number | null>(null);
  const live = !!workout && isLive(workout, sets?.[sets.length - 1]?.createdAt, new Date());
  useWakeLock(live);

  // El casillero que se escribe queda a la vista, arriba del teclado.
  useEffect(() => {
    if (cell) document.querySelector('.cell.active')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [cell]);

  // Al tildar en otro ejercicio, el − y el + se van del de arriba. Sin esto los renglones se corren
  // y el toque siguiente cae en otra serie.
  const still = useRef<{ el: HTMLElement; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!still.current) return;
    const { el, top } = still.current;
    still.current = null;
    window.scrollBy(0, el.getBoundingClientRect().top - top);
  }, [focus]);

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
  if (!workout || !sets || !exercises || routine === undefined) return <div className="screen" />;

  const byId = new Map(exercises.map((e) => [e.id, e]));
  const targets = new Map<string, RoutineItem>();
  for (const item of routine?.items ?? []) if (byId.has(item.exerciseId)) targets.set(item.exerciseId, item);
  const countOf = (exerciseId: string) => sets.filter((s) => s.exerciseId === exerciseId).length;

  // Orden: primero los de la rutina, después los que se hicieron, después los recién agregados.
  const order = [...new Set([...targets.keys(), ...sets.map((s) => s.exerciseId), ...added])].filter((x) => byId.has(x));
  const supersets = workout.supersets ?? [];
  const blocks = groupBlocks(order, supersets);

  // Al volver a abrir la app, sigue desde la última serie que se hizo.
  const latest = sets[sets.length - 1]?.exerciseId;
  const current =
    focus ?? nextExercise(blocks, latest, countOf, (x) => countOf(x) < (targets.get(x)?.sets ?? 1)) ?? latest ?? order[order.length - 1];

  const total = [...targets.values()].reduce((n, t) => n + (t.sets ?? 0), 0);
  const done = [...targets.values()].reduce((n, t) => n + Math.min(countOf(t.exerciseId), t.sets ?? 0), 0);

  function onSaved(exerciseId: string, count: number, planned: number) {
    const block = blocks.find((b) => b.includes(exerciseId)) ?? [exerciseId];
    const el = document.getElementById(`ej-${exerciseId}`);
    still.current = el && current !== exerciseId ? { el, top: el.getBoundingClientRect().top } : null;
    const counts = (x: string) => (x === exerciseId ? count : countOf(x));
    const missing = (x: string) => counts(x) < (targets.get(x)?.sets ?? (x === exerciseId ? planned : 1));
    // Intercalado: al otro ejercicio sin descanso; se descansa cuando los dos van parejos.
    const other = nextInSuperset(block, exerciseId, counts, (x) => targets.get(x)?.sets ?? planned);
    if (other) {
      setRestEnd(null);
      setFocus(other);
      scrollToExercise(other);
      return;
    }
    if (live && restSeconds > 0) setRestEnd(Date.now() + restSeconds * 1000);
    const next = nextExercise(blocks, exerciseId, counts, missing);
    setFocus(next ?? exerciseId);
    if (next && next !== exerciseId) scrollToExercise(next);
  }

  async function link(a: string, b: string) {
    const others = supersets.map((g) => g.filter((x) => x !== b)).filter((g) => g.length > 1);
    const group = others.find((g) => g.includes(a));
    await updateWorkout(workout!.id, {
      supersets: group ? others.map((g) => (g === group ? [...g, b] : g)) : [...others, [a, b]],
    });
    setPanel(null);
  }
  async function unlink(a: string) {
    await updateWorkout(workout!.id, { supersets: supersets.map((g) => g.filter((x) => x !== a)).filter((g) => g.length > 1) });
    setPanel(null);
  }

  const table = (exerciseId: string) => (
    <SetTable
      key={exerciseId}
      workout={workout}
      exercise={byId.get(exerciseId)!}
      target={targets.get(exerciseId)}
      sets={sets.filter((s) => s.exerciseId === exerciseId).sort((a, b) => a.order - b.order)}
      current={current === exerciseId}
      cell={cell?.exerciseId === exerciseId ? cell : null}
      onCell={(c) => {
        setCell(c);
        if (c) setFocus(c.exerciseId);
      }}
      onSaved={(count, planned) => onSaved(exerciseId, count, planned)}
      onMenu={() => {
        setCell(null);
        setPanel({ kind: 'menu', exercise: byId.get(exerciseId)! });
      }}
    />
  );
  const linked = (exerciseId: string) => blocks.some((b) => b.length > 1 && b.includes(exerciseId));

  return (
    <div className={`screen workout ${cell ? 'with-keypad' : restEnd ? 'with-timer' : ''}`}>
      <header className="workout-top">
        <button className="icon-button" onClick={() => back('/')} aria-label="Volver">
          ←
        </button>
        <div className="top-title">
          <h1>{routine?.name ?? groupsLabel(workout.groups)}</h1>
          <span className="muted small">
            {formatShort(workout.date)}
            {total > 0 && ` · ${done} de ${total} series`}
          </span>
        </div>
        <button className="finish" onClick={() => go('/')}>
          Terminar
        </button>
        {total > 0 && (
          <div className="workout-progress">
            <div style={{ width: `${(done / total) * 100}%` }} />
          </div>
        )}
      </header>

      {order.length === 0 && <p className="muted empty">Agregá el primer ejercicio para empezar.</p>}

      {blocks.map((block) =>
        block.length > 1 ? (
          <div key={block.join()} className="superset">
            <span className="superset-label">Intercalados</span>
            {block.map(table)}
          </div>
        ) : (
          table(block[0])
        ),
      )}

      <button className="add-exercise" onClick={() => setPanel({ kind: 'add' })}>
        + Agregar ejercicio
      </button>

      <div className="workout-options">
        {live && (
          <button onClick={() => setPanel({ kind: 'rest' })}>
            <span>Descanso</span>
            <span className="muted">{restSeconds ? formatRest(restSeconds) : 'Sin descanso'}</span>
          </button>
        )}
        <button onClick={() => setPanel({ kind: 'groups' })}>
          <span>Músculos</span>
          <span className="muted">{groupsLabel(workout.groups)}</span>
        </button>
      </div>

      <NoteField workout={workout} />

      {restEnd && !cell && <RestTimer end={restEnd} onChange={setRestEnd} />}

      {panel?.kind === 'add' && (
        <ExercisePicker
          groups={workout.groups}
          exclude={order}
          onPick={(e) => {
            setAdded((p) => [...p, e.id]);
            setFocus(e.id);
            setPanel(null);
            scrollToExercise(e.id);
          }}
          onClose={() => setPanel(null)}
        />
      )}

      {panel?.kind === 'rest' && (
        <Sheet title="Descanso" onClose={() => setPanel(null)}>
          <RestPicker />
          <button className="primary big" onClick={() => setPanel(null)}>
            Listo
          </button>
        </Sheet>
      )}

      {panel?.kind === 'groups' && (
        <Sheet title={live ? '¿Qué entrenás hoy?' : '¿Qué entrenaste?'} onClose={() => setPanel(null)}>
          <GroupChips value={workout.groups} onChange={(groups) => updateWorkout(workout.id, { groups })} />
          <button className="primary big" onClick={() => setPanel(null)}>
            Listo
          </button>
        </Sheet>
      )}

      {panel?.kind === 'menu' && (
        <Sheet title={panel.exercise.name} onClose={() => setPanel(null)}>
          <div className="workout-options">
            {linked(panel.exercise.id) ? (
              <button onClick={() => unlink(panel.exercise.id)}>Dejar de intercalar</button>
            ) : (
              order.length > 1 && (
                <button onClick={() => setPanel({ kind: 'superset', exercise: panel.exercise })}>Intercalar con otro ejercicio</button>
              )
            )}
            <button onClick={() => setPanel({ kind: 'equipment', exercise: panel.exercise })}>Con qué se hace</button>
            <button onClick={() => go(`/ejercicio/${panel.exercise.id}`)}>Ver historial y avance</button>
            {!targets.has(panel.exercise.id) && countOf(panel.exercise.id) === 0 && (
              <button
                className="danger"
                onClick={() => {
                  setAdded((p) => p.filter((x) => x !== panel.exercise.id));
                  setPanel(null);
                }}
              >
                Quitar del entrenamiento
              </button>
            )}
          </div>
        </Sheet>
      )}

      {panel?.kind === 'superset' && (
        <Sheet title="¿Con cuál lo intercalás?" onClose={() => setPanel(null)}>
          <div className="workout-options">
            {order
              .filter((x) => x !== panel.exercise.id)
              .map((x) => (
                <button key={x} onClick={() => link(panel.exercise.id, x)}>
                  {byId.get(x)!.name}
                </button>
              ))}
          </div>
        </Sheet>
      )}

      {panel?.kind === 'equipment' && (
        <EquipmentSheet exercise={byId.get(panel.exercise.id) ?? panel.exercise} onClose={() => setPanel(null)} />
      )}
    </div>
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
