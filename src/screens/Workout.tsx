import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { EquipmentSheet } from '../components/EquipmentSheet';
import { ExercisePicker } from '../components/ExercisePicker';
import { GroupChips } from '../components/GroupChips';
import { RestPicker, useRestSeconds } from '../components/RestPicker';
import { RestTimer } from '../components/RestTimer';
import { RoutineButtons } from '../components/RoutineButtons';
import { SetTable, type Cell } from '../components/SetTable';
import { Sheet } from '../components/Sheet';
import { changeRoutine, deleteSet, getRoutine, getWorkout, lastSessionSets, listExercises, listRoutines, setMeasure, setsForWorkout, updateWorkout } from '../data/db';
import { groupsLabel, type Exercise, type RoutineItem, type Workout } from '../data/types';
import { formatRest, formatShort, isLive } from '../lib/dates';
import { isTimed } from '../lib/duration';
import { groupBlocks, nextExercise, nextInSuperset, plannedWithout } from '../lib/setRows';
import { notForSwap, planToday, skipExercise, swapExercise } from '../lib/todayPlan';
import { useWakeLock } from '../lib/useWakeLock';
import { back, go } from '../router';

type Panel = { kind: 'add' | 'groups' | 'rest' | 'finish' | 'routine' } | { kind: 'menu' | 'equipment' | 'load' | 'superset' | 'swap'; exercise: Exercise };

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
  const hasRoutines = useLiveQuery(async () => (await listRoutines()).length > 0);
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
  const countOf = (exerciseId: string) => sets.filter((s) => s.exerciseId === exerciseId).length;

  const { order, targets, insteadOf } = planToday({
    items: routine?.items ?? [],
    changes: workout,
    done: sets.map((s) => s.exerciseId),
    added,
    byId,
  });
  const skipped = (workout.skipped ?? []).filter((x) => byId.has(x) && !order.includes(x));
  /** Las series de la rutina, sin las que se sacaron con la cruz. */
  const plannedOf = (id: string, removed = workout.removedRows?.[id]) => {
    const planned = targets.get(id)?.sets;
    return planned ? plannedWithout(planned, removed, sets.filter((s) => s.exerciseId === id)) : undefined;
  };
  const supersets = workout.supersets ?? [];
  const blocks = groupBlocks(order, supersets);

  // Al volver a abrir la app, sigue desde la última serie que se hizo.
  const latest = sets[sets.length - 1]?.exerciseId;
  const current =
    focus ?? nextExercise(blocks, latest, countOf, (x) => countOf(x) < (plannedOf(x) ?? 1)) ?? latest ?? order[order.length - 1];

  const goals = [...targets.keys()].map((id) => ({ id, planned: plannedOf(id) ?? 0 }));
  const total = goals.reduce((n, g) => n + g.planned, 0);
  const done = goals.reduce((n, g) => n + Math.min(countOf(g.id), g.planned), 0);
  const pending = goals.filter((g) => countOf(g.id) < g.planned);

  function onSaved(exerciseId: string, count: number, planned: number) {
    const block = blocks.find((b) => b.includes(exerciseId)) ?? [exerciseId];
    const el = document.getElementById(`ej-${exerciseId}`);
    still.current = el && current !== exerciseId ? { el, top: el.getBoundingClientRect().top } : null;
    const counts = (x: string) => (x === exerciseId ? count : countOf(x));
    const missing = (x: string) => counts(x) < (plannedOf(x) ?? (x === exerciseId ? planned : 1));
    // Intercalado: al otro ejercicio sin descanso; se descansa cuando los dos van parejos.
    const other = nextInSuperset(block, exerciseId, counts, (x) => plannedOf(x) ?? planned);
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

  /** Cambia un ejercicio solo en este entrenamiento, y sigue con el nuevo. */
  async function swap(from: string, to: string) {
    // Uno recién agregado y sin series no está guardado en ningún lado: alcanza con reemplazarlo.
    if (!targets.has(from) && countOf(from) === 0 && !insteadOf.has(from)) setAdded((p) => p.map((x) => (x === from ? to : x)));
    else await updateWorkout(workout!.id, swapExercise(workout!, from, to));
    setPanel(null);
    setRestEnd(null);
    setFocus(to);
    scrollToExercise(to);
  }

  async function remove(exercise: Exercise) {
    const done = sets!.filter((s) => s.exerciseId === exercise.id);
    const loss = done.length === 1 ? 'Se borra la serie que cargaste.' : `Se borran las ${done.length} series que cargaste.`;
    if (done.length > 0 && !confirm(`¿Quitar «${exercise.name}» de este entrenamiento? ${loss}`)) return;
    for (const s of done) await deleteSet(s.id);
    // Si ya se había cambiado por otro, sin series no aparece más: sigue el otro.
    const skip = targets.has(exercise.id) && !workout!.swaps?.[exercise.id];
    // Si después se vuelve a poner, vuelve con todas sus series.
    const { [exercise.id]: _, ...removedRows } = workout!.removedRows ?? {};
    await updateWorkout(workout!.id, { removedRows, ...(skip ? skipExercise(workout!, exercise.id) : {}) });
    setAdded((p) => p.filter((x) => x !== exercise.id));
    if (current === exercise.id) setFocus(null);
    setPanel(null);
  }

  /** Se sacó o se volvió a poner una serie. Sin ninguna, se quita el ejercicio, que después se puede volver a poner. */
  async function changeRows(exercise: Exercise, removed: number[], left: number) {
    if (left === 0) return remove(exercise);
    const { [exercise.id]: _, ...others } = workout!.removedRows ?? {};
    await updateWorkout(workout!.id, { removedRows: removed.length ? { ...others, [exercise.id]: removed } : others });
    // Con las que quedan ya terminó: toca el siguiente.
    const count = countOf(exercise.id);
    if (current !== exercise.id || count === 0 || count < left) return;
    setFocus(nextExercise(blocks, exercise.id, countOf, (x) => x !== exercise.id && countOf(x) < (plannedOf(x) ?? 1)) ?? exercise.id);
  }

  /** Se había elegido mal: arranca la otra rutina. Lo que ya se hizo queda abajo. */
  async function pickRoutine(routineId?: string) {
    await changeRoutine(workout!.id, routineId);
    setAdded([]);
    setFocus(null);
    setRestEnd(null);
    setPanel(null);
    window.scrollTo(0, 0);
  }

  const onlyToday = live ? 'Solo hoy' : 'Solo ese día';
  const restore = (id: string) => updateWorkout(workout.id, { skipped: (workout.skipped ?? []).filter((x) => x !== id) });

  const table = (exerciseId: string) => (
    <SetTable
      key={exerciseId}
      workout={workout}
      exercise={byId.get(exerciseId)!}
      target={targets.get(exerciseId)}
      insteadOf={byId.get(insteadOf.get(exerciseId) ?? '')?.name}
      sets={sets.filter((s) => s.exerciseId === exerciseId).sort((a, b) => a.order - b.order)}
      current={current === exerciseId}
      live={live}
      cell={cell?.exerciseId === exerciseId ? cell : null}
      onCell={(c) => {
        setCell(c);
        if (c) setFocus(c.exerciseId);
      }}
      onSaved={(count, planned) => onSaved(exerciseId, count, planned)}
      onTimer={() => {
        setFocus(exerciseId);
        setRestEnd(null);
      }}
      onRows={(removed, left) => void changeRows(byId.get(exerciseId)!, removed, left)}
      onLoad={() => setPanel({ kind: 'load', exercise: byId.get(exerciseId)! })}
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
        <button className="finish" onClick={() => (pending.length > 0 ? setPanel({ kind: 'finish' }) : go('/'))}>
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

      {skipped.map((x) => (
        <div key={x} className="skipped">
          <span className="muted">Quitaste {byId.get(x)!.name}</span>
          <button className="link" onClick={() => restore(x)}>
            Volver a poner
          </button>
        </div>
      ))}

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
        {(routine || hasRoutines) && (
          <button
            onClick={() => {
              setCell(null);
              setPanel({ kind: 'routine' });
            }}
          >
            <span>Rutina</span>
            <span className="muted">{routine?.name ?? 'Sin rutina'}</span>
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
            if (workout.skipped?.includes(e.id)) void restore(e.id);
            setAdded((p) => [...p, e.id]);
            setFocus(e.id);
            setPanel(null);
            scrollToExercise(e.id);
          }}
          onClose={() => setPanel(null)}
        />
      )}

      {panel?.kind === 'finish' && (
        <Sheet title="Quedan series sin tildar" onClose={() => setPanel(null)}>
          <p>Solo se guardan las tildadas. Estas no van a contar:</p>
          <ul className="pending-sets">
            {pending.map((g) => (
              <li key={g.id}>
                <span>{byId.get(g.id)!.name}</span>
                <span className="muted">
                  {g.planned - countOf(g.id)} de {g.planned}
                </span>
              </li>
            ))}
          </ul>
          <button className="primary big" onClick={() => go('/')}>
            Terminar igual
          </button>
          <button className="secondary big" onClick={() => setPanel(null)}>
            Seguir cargando
          </button>
        </Sheet>
      )}

      {panel?.kind === 'rest' && (
        <Sheet title="Descanso" onClose={() => setPanel(null)}>
          <RestPicker />
          <button className="primary big" onClick={() => setPanel(null)}>
            Listo
          </button>
        </Sheet>
      )}

      {panel?.kind === 'routine' && (
        <Sheet title={routine ? 'Cambiar rutina' : 'Elegir rutina'} onClose={() => setPanel(null)}>
          {sets.length > 0 && (
            <p className="muted small">
              {sets.length === 1 ? 'La serie que ya tildaste no se borra' : `Las ${sets.length} series que ya tildaste no se borran`}: lo que
              no esté en la otra rutina queda abajo.
            </p>
          )}
          <RoutineButtons current={routine?.id} onPick={(r) => void pickRoutine(r.id)} />
          {routine && (
            <button className="link" onClick={() => void pickRoutine()}>
              Seguir sin rutina
            </button>
          )}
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
            {insteadOf.has(panel.exercise.id) && (
              <button onClick={() => swap(panel.exercise.id, insteadOf.get(panel.exercise.id)!)}>
                Volver a {byId.get(insteadOf.get(panel.exercise.id)!)!.name}
              </button>
            )}
            <button onClick={() => setPanel({ kind: 'swap', exercise: panel.exercise })}>
              <span>Cambiar por otro</span>
              {targets.has(panel.exercise.id) && <span className="muted">{onlyToday}</span>}
            </button>
            {linked(panel.exercise.id) ? (
              <button onClick={() => unlink(panel.exercise.id)}>Dejar de intercalar</button>
            ) : (
              order.length > 1 && (
                <button onClick={() => setPanel({ kind: 'superset', exercise: panel.exercise })}>Intercalar con otro ejercicio</button>
              )
            )}
            <button onClick={() => setPanel({ kind: 'equipment', exercise: panel.exercise })}>Con qué se hace</button>
            <MeasureOption
              exercise={panel.exercise}
              target={targets.get(panel.exercise.id)}
              date={workout.date}
              onDone={() => setPanel(null)}
            />
            <button onClick={() => go(`/ejercicio/${panel.exercise.id}`)}>Ver historial y avance</button>
            <button className="danger" onClick={() => remove(panel.exercise)}>
              <span>Quitar</span>
              {targets.has(panel.exercise.id) && <span className="muted">{onlyToday}</span>}
            </button>
          </div>
        </Sheet>
      )}

      {panel?.kind === 'swap' && (
        <ExercisePicker
          title={`Cambiar ${panel.exercise.name}`}
          note={routine ? 'Solo en este entrenamiento: la rutina queda igual.' : undefined}
          groups={[panel.exercise.group]}
          similarTo={panel.exercise}
          exclude={notForSwap(workout, order, panel.exercise.id)}
          onPick={(e) => swap(panel.exercise.id, e.id)}
          onClose={() => setPanel(null)}
        />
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

      {(panel?.kind === 'equipment' || panel?.kind === 'load') && (
        <EquipmentSheet
          exercise={byId.get(panel.exercise.id) ?? panel.exercise}
          onlyLoad={panel.kind === 'load'}
          onClose={() => setPanel(null)}
        />
      )}
    </div>
  );
}

/** Pasar un ejercicio de repeticiones a tiempo, o al revés. */
function MeasureOption({
  exercise,
  target,
  date,
  onDone,
}: {
  exercise: Exercise;
  target?: RoutineItem;
  date: string;
  onDone: () => void;
}) {
  const last = useLiveQuery(() => lastSessionSets(exercise.id, date), [exercise.id, date]);
  const timed = isTimed(exercise, { target, last });
  return (
    <button onClick={() => setMeasure(exercise.id, timed ? 'reps' : 'tiempo').then(onDone)}>
      <span>{timed ? 'Contar repeticiones' : 'Contar por tiempo'}</span>
      <span className="muted">Ahora: {timed ? 'tiempo' : 'repeticiones'}</span>
    </button>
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
