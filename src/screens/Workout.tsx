import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { EquipmentIcon } from '../components/EquipmentIcon';
import { EquipmentSheet } from '../components/EquipmentSheet';
import { ExerciseImageButton } from '../components/ExerciseImage';
import { ExercisePicker } from '../components/ExercisePicker';
import { GroupChips } from '../components/GroupChips';
import { RestPicker, useRestSeconds } from '../components/RestPicker';
import { RestTimer } from '../components/RestTimer';
import { Sheet } from '../components/Sheet';
import { Stepper, parseNumber } from '../components/Stepper';
import {
  addSet,
  deleteSet,
  getRoutine,
  getWorkout,
  lastSessionSets,
  listExercises,
  setWeightUnit,
  setsForWorkout,
  updateSet,
  updateWorkout,
} from '../data/db';
import { KG_PER_LB, equipmentOf, kgOf, toKg, unitFor, unitOf, type Unit, type WeightUnit } from '../data/equipment';
import { groupsLabel, type Exercise, type RoutineItem, type Workout, type WorkoutSet } from '../data/types';
import { unlockAudio } from '../lib/alerts';
import { formatShort, isLive } from '../lib/dates';
import { firstReps } from '../lib/routineText';
import { formatKg, formatLoad, formatWeight, kgEquivalent, summarizeSets } from '../lib/stats';
import { useWakeLock } from '../lib/useWakeLock';
import { back, go } from '../router';

export function WorkoutScreen({ id }: { id: string }) {
  const workout = useLiveQuery(() => getWorkout(id).then((w) => w ?? null), [id]);
  const sets = useLiveQuery(() => setsForWorkout(id), [id]);
  const exercises = useLiveQuery(listExercises);
  const routine = useLiveQuery(
    () => (workout?.routineId ? getRoutine(workout.routineId).then((r) => r ?? null) : null),
    [workout?.routineId],
  );
  const restSeconds = useRestSeconds();
  const [pending, setPending] = useState<string[]>([]); // agregados que todavía no tienen series
  const [active, setActive] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [editingGroups, setEditingGroups] = useState(false);
  const [restEnd, setRestEnd] = useState<number | null>(null);
  const live = !!workout && isLive(workout, sets?.[sets.length - 1]?.createdAt, new Date());
  useWakeLock(live);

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
  const order: string[] = [];
  for (const exerciseId of targets.keys()) order.push(exerciseId);
  for (const s of sets) if (!order.includes(s.exerciseId)) order.push(s.exerciseId);
  for (const p of pending) if (!order.includes(p)) order.push(p);

  // Abierto: el que eligió el usuario; si no, el primero de la rutina sin terminar; si no, el último.
  const unfinished = [...targets.values()].find((t) => countOf(t.exerciseId) < (t.sets ?? 1));
  const current = active ?? unfinished?.exerciseId ?? order[order.length - 1] ?? null;

  function pick(e: Exercise) {
    setPending((p) => [...p, e.id]);
    setActive(e.id);
    setPicking(false);
  }

  function onSetSaved(exerciseId: string, count: number) {
    if (live && restSeconds > 0) setRestEnd(Date.now() + restSeconds * 1000);
    // Al llegar a las series de la rutina, se abre solo el ejercicio que sigue.
    const target = targets.get(exerciseId);
    if (target?.sets && count >= target.sets) setActive(null);
  }

  return (
    <div className={`screen workout ${restEnd ? 'with-timer' : ''}`}>
      <header className="top">
        <button className="icon-button" onClick={() => back('/')} aria-label="Volver">
          ←
        </button>
        <div className="top-title">
          <h1>{routine?.name ?? groupsLabel(workout.groups)}</h1>
          <span className="muted small">
            {formatShort(workout.date)}
            {routine && ` · ${groupsLabel(workout.groups)}`}
          </span>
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
            target={targets.get(exerciseId)}
            sets={sets.filter((s) => s.exerciseId === exerciseId).sort((a, b) => a.order - b.order)}
            expanded={current === exerciseId}
            onToggle={() => setActive(current === exerciseId ? '' : exerciseId)}
            onSaved={(count) => onSetSaved(exerciseId, count)}
          />
        );
      })}

      <button className="secondary big" onClick={() => setPicking(true)}>
        + Agregar ejercicio
      </button>

      {live && <RestPicker />}

      <NoteField workout={workout} />

      <button className="primary big" onClick={() => go('/')}>
        Terminar
      </button>

      {restEnd && <RestTimer end={restEnd} onChange={setRestEnd} />}

      {picking && (
        <ExercisePicker groups={workout.groups} exclude={order} onPick={pick} onClose={() => setPicking(false)} />
      )}

      {editingGroups && (
        <Sheet title={live ? '¿Qué entrenás hoy?' : '¿Qué entrenaste?'} onClose={() => setEditingGroups(false)}>
          <GroupChips value={workout.groups} onChange={(groups) => updateWorkout(workout.id, { groups })} />
          <button className="primary big" onClick={() => setEditingGroups(false)}>
            Listo
          </button>
        </Sheet>
      )}
    </div>
  );
}

/** El peso de la serie anterior, en la unidad en que se anota ahora. Vacío si no se puede pasar. */
function suggestWeight(prev: WorkoutSet | undefined, unit: Unit): string {
  if (!prev) return '';
  const from = unitOf(prev);
  if (from === unit) return formatWeight(prev.weight);
  if (from === 'ladrillos' || unit === 'ladrillos') return '';
  return String(Math.round(unit === 'lb' ? prev.weight / KG_PER_LB : toKg(prev.weight, from)));
}

/** Repeticiones objetivo de cada serie, si la rutina las da una por una ("12-10-8-6"). */
function repsPerSet(target: RoutineItem | undefined): number[] {
  if (!target?.reps || /\ba\b/.test(target.reps)) return [];
  const nums = target.reps.split(/[-/,]/).map((n) => parseInt(n, 10));
  return nums.length > 1 && nums.every(Number.isFinite) ? nums : [];
}

function targetText(t: RoutineItem): string {
  if (t.sets && t.reps) return `${t.sets} × ${t.reps}`;
  if (t.sets) return `${t.sets} series`;
  return `${t.reps} repeticiones`;
}

function ExerciseBlock({
  workout,
  exercise,
  target,
  sets,
  expanded,
  onToggle,
  onSaved,
}: {
  workout: Workout;
  exercise: Exercise;
  target?: RoutineItem;
  sets: WorkoutSet[];
  expanded: boolean;
  onToggle: () => void;
  onSaved: (count: number) => void;
}) {
  const last = useLiveQuery(() => lastSessionSets(exercise.id, workout.date), [exercise.id, workout.date]);
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('10');
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<WorkoutSet | null>(null);
  const [editingUnit, setEditingUnit] = useState<Unit>('kg');
  const [changing, setChanging] = useState(false);
  const touched = useRef(false);
  const equipment = equipmentOf(exercise);
  const exerciseUnit = unitFor(exercise);
  const unit = editing ? editingUnit : exerciseUnit;

  // Valores sugeridos para la próxima serie:
  // peso de la serie anterior de hoy (o de la última vez); repeticiones de la rutina si las da
  // serie por serie, si no las de la serie anterior, si no las de la rutina.
  const prev = sets[sets.length - 1] ?? last?.[0];
  const perSet = repsPerSet(target);
  const suggested = {
    weight: suggestWeight(prev, exerciseUnit),
    reps: String(perSet[sets.length] ?? prev?.reps ?? (target ? firstReps(target.reps) : null) ?? 10),
  };
  const applySuggested = () => {
    setWeight(suggested.weight);
    setReps(suggested.reps);
  };
  useEffect(() => {
    if (!touched.current && !editing) applySuggested();
  }, [prev?.id, prev?.unit, exerciseUnit, sets.length, target?.reps]); // eslint-disable-line react-hooks/exhaustive-deps

  const w = parseNumber(weight);
  const r = parseNumber(reps);
  const plate = editing ?? exercise;
  const kg = w !== null && unit !== 'kg' ? kgOf({ weight: w, unit, plateWeight: plate.plateWeight, plateUnit: plate.plateUnit }) : null;
  const valid = w !== null && w >= 0 && r !== null && r >= 1 && Number.isInteger(r);

  async function save() {
    if (w === null || r === null || !valid || saving) return;
    setSaving(true);
    try {
      if (editing) {
        await updateSet(editing.id, w, r, unit);
        setEditing(null);
        touched.current = false;
        applySuggested();
      } else {
        unlockAudio();
        await addSet(workout, exercise.id, w, r);
        touched.current = false;
        navigator.vibrate?.(30);
        onSaved(sets.length + 1);
      }
    } finally {
      setSaving(false);
    }
  }

  function startEdit(s: WorkoutSet) {
    setEditing(s);
    setEditingUnit(unitOf(s));
    setWeight(formatWeight(s.weight));
    setReps(String(s.reps));
  }

  function cancelEdit() {
    setEditing(null);
    touched.current = false;
    applySuggested();
  }

  async function remove(s: WorkoutSet) {
    if (!confirm(`¿Borrar la serie ${s.order} (${formatLoad(s.weight, unitOf(s))} × ${s.reps})?`)) return;
    if (editing?.id === s.id) cancelEdit();
    await deleteSet(s.id);
  }

  // Al editar una serie, la unidad cambia solo en esa. Si no, queda para las próximas del ejercicio.
  function changeUnit(u: WeightUnit) {
    if (editing) setEditingUnit(u);
    else void setWeightUnit(exercise.id, u);
  }

  const edit = (setter: (v: string) => void) => (v: string) => {
    touched.current = true;
    setter(v);
  };

  const done = target?.sets ? sets.length >= target.sets : false;

  return (
    <section className={`card exercise ${expanded ? 'expanded' : ''} ${done ? 'done' : ''}`}>
      <div className="exercise-top">
        <button
          className="equipment-button"
          onClick={() => setChanging(true)}
          aria-label={`Cambiar con qué se hace ${exercise.name}`}
        >
          <EquipmentIcon type={equipment} size={34} />
        </button>
        <button className="exercise-head" onClick={onToggle} aria-expanded={expanded}>
          <span>
            <strong>{exercise.name}</strong>
            {!expanded && sets.length > 0 && <span className="muted small block">{summarizeSets(sets)}</span>}
            {!expanded && sets.length === 0 && target && (
              <span className="muted small block">Objetivo: {targetText(target)}</span>
            )}
          </span>
          <span className="badge">
            {target?.sets ? `${sets.length}/${target.sets}` : sets.length} {(target?.sets ?? sets.length) === 1 ? 'serie' : 'series'}
            {done && ' ✓'}
          </span>
        </button>
        {expanded && <ExerciseImageButton exercise={exercise} />}
      </div>
      {changing && <EquipmentSheet exercise={exercise} onClose={() => setChanging(false)} />}

      {expanded && (
        <>
          {target && (
            <p className="target small">
              Objetivo: <strong>{targetText(target)}</strong>
            </p>
          )}
          {last && last.length > 0 && (
            <p className="last-time small">
              La última vez ({formatShort(last[0].date)}): <strong>{summarizeSets(last)}</strong>
              {kgEquivalent(last) && ` (${kgEquivalent(last)})`}
              {last.some((s) => (unitOf(s) === 'ladrillos') !== (exerciseUnit === 'ladrillos')) && (
                <button className="link small block" onClick={() => setChanging(true)}>
                  ¿Eran {exerciseUnit}? Corregir
                </button>
              )}
            </p>
          )}

          {sets.length > 0 && (
            <ol className="sets">
              {sets.map((s) => (
                <li key={s.id} className={editing?.id === s.id ? 'editing' : ''}>
                  <span className="set-num">{s.order}</span>
                  <button className="set-value" onClick={() => startEdit(s)} aria-label={`Editar serie ${s.order}`}>
                    {formatLoad(s.weight, unitOf(s))} × {s.reps}
                    <span className="muted small">
                      {kgEquivalent([s]) && ` (${kgEquivalent([s])})`} · editar
                    </span>
                  </button>
                  <button className="icon-button small" onClick={() => remove(s)} aria-label={`Borrar serie ${s.order}`}>
                    ✕
                  </button>
                </li>
              ))}
            </ol>
          )}

          <div className="editor">
            <Stepper
              label={
                unit === 'ladrillos' ? 'Cantidad de ladrillos' : equipment === 'mancuernas' ? 'Peso de una mancuerna' : 'Peso'
              }
              value={weight}
              onChange={edit(setWeight)}
              step={unit === 'ladrillos' ? 1 : unit === 'lb' ? 5 : 2.5}
              unit={unit === 'ladrillos' ? undefined : unit}
              onUnitChange={unit === 'ladrillos' ? undefined : changeUnit}
              decimal
            />
            {unit === 'lb' && kg !== null && <span className="muted small equivalent">Son {formatKg(kg)} kg</span>}
            {unit === 'ladrillos' && (
              <button className="link small equivalent" onClick={() => setChanging(true)}>
                {plate.plateWeight
                  ? `Ladrillos de ${formatLoad(plate.plateWeight, plate.plateUnit ?? 'kg')}${kg !== null ? `: son ${formatKg(kg)} kg` : ''}`
                  : '+ Poner cuánto pesa cada ladrillo'}
              </button>
            )}
            <Stepper label="Repeticiones" value={reps} onChange={edit(setReps)} step={1} />
          </div>
          <button className="primary big" onClick={save} disabled={!valid || saving}>
            {editing ? `Guardar cambios de la serie ${editing.order}` : `Guardar serie ${sets.length + 1}`}
          </button>
          {editing && (
            <button className="link" onClick={cancelEdit}>
              Cancelar la edición
            </button>
          )}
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
