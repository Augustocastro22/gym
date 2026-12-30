import { Fragment, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { addSet, deleteSet, lastSessionSets, setWeightUnit, updateSet } from '../data/db';
import { equipmentOf, isRepsOnly, kgOf, unitFor, unitOf, type Unit, type WeightUnit } from '../data/equipment';
import type { Exercise, RoutineItem, Workout, WorkoutSet } from '../data/types';
import { unlockAudio } from '../lib/alerts';
import { loadDrafts, saveDrafts } from '../lib/drafts';
import { buildRows, plannedSets, previousText, targetText, type Draft } from '../lib/setRows';
import { formatKg, formatLoad, formatWeight } from '../lib/stats';
import { ExerciseThumb } from './ExerciseImage';
import { Keypad } from './Keypad';
import { bumpValue, parseNumber } from './Stepper';

const DOUBLE_TAP_MS = 400;

/** De a cuánto suman y restan los botones. */
const stepOf = (field: Cell['field'], unit: Unit) => (field === 'reps' || unit === 'ladrillos' ? 1 : unit === 'lb' ? 5 : 2.5);

export interface Cell {
  exerciseId: string;
  row: number;
  field: 'weight' | 'reps';
}

/** Un ejercicio del entrenamiento: un renglón por serie, que se carga tildándolo. */
export function SetTable({
  workout,
  exercise,
  target,
  sets,
  current,
  cell,
  onCell,
  onSaved,
  onMenu,
}: {
  workout: Workout;
  exercise: Exercise;
  target?: RoutineItem;
  sets: WorkoutSet[];
  current: boolean; // el que toca ahora: es el único que resalta la serie que sigue
  cell: Cell | null; // el casillero que se está escribiendo, si es de este ejercicio
  onCell: (cell: Cell | null) => void;
  onSaved: (count: number, planned: number) => void;
  onMenu: () => void;
}) {
  const lastSets = useLiveQuery(() => lastSessionSets(exercise.id, workout.date), [exercise.id, workout.date]);
  const last = lastSets ?? [];
  const [drafts, setDrafts] = useState<Record<number, Draft>>(() => loadDrafts(workout.id, exercise.id));
  const [extra, setExtra] = useState(0);
  const [typed, setTyped] = useState<string | null>(null); // lo que se escribe en una serie ya hecha
  const busy = useRef(false);
  const lastToggle = useRef({ row: -1, at: 0 });
  useEffect(() => {
    if (Object.keys(drafts).length > 0) saveDrafts(workout.id, exercise.id, drafts);
  }, [drafts, workout.id, exercise.id]);

  const equipment = equipmentOf(exercise);
  const unit = unitFor(exercise);
  const repsOnly = isRepsOnly(exercise);
  const planned = plannedSets(target, last);
  const rows = buildRows({ sets, last, target, count: planned + extra, unit, drafts });
  const finished = sets.length >= planned;
  const nextIndex = rows.findIndex((r) => !r.set);

  const editing = cell ? rows[cell.row] : undefined;
  // Mientras se escribe se ve tal cual, aunque esté vacío.
  const written = cell && (editing?.set ? typed : drafts[cell.row]?.[cell.field]);
  const value = cell && editing ? (written ?? editing[cell.field]) : '';

  // Lo que se corrige en una serie ya hecha se guarda al salir del casillero.
  const pending = useRef<(() => void) | null>(null);
  const cellKey = cell ? `${cell.row}-${cell.field}` : '';
  useEffect(() => {
    if (!cellKey) return;
    return () => {
      pending.current?.();
      pending.current = null;
      setTyped(null);
    };
  }, [cellKey]);
  // En un efecto y no al dibujar: al salir, lo de arriba todavía tiene que ver lo último que se escribió.
  useEffect(() => {
    const s = editing?.set;
    const n = typed === null ? null : parseNumber(typed);
    pending.current =
      !cell || !s || n === null
        ? null
        : () => {
            if (cell.field === 'weight') void updateSet(s.id, n, s.reps);
            else if (n >= 1) void updateSet(s.id, s.weight, Math.round(n));
          };
  });

  const open = (row: number, field: Cell['field']) => onCell({ exerciseId: exercise.id, row, field });

  const draft = (row: number, field: Cell['field'], v: string) => setDrafts((d) => ({ ...d, [row]: { ...d[row], [field]: v } }));

  function type(v: string) {
    if (!cell) return;
    if (editing?.set) setTyped(v);
    else draft(cell.row, cell.field, v);
  }

  // El − y el + de la serie que toca, debajo de su renglón.
  const bumper = (row: number, field: Cell['field']) => {
    const step = stepOf(field, unit);
    const bump = (delta: number) => draft(row, field, bumpValue(rows[row][field], delta, field === 'reps' ? 1 : 0));
    const what = field === 'reps' ? 'repeticiones' : unit === 'ladrillos' ? 'ladrillos' : unit;
    return (
      <div className="bumper" role="group" aria-label={field === 'reps' ? 'Repeticiones' : 'Peso'}>
        <button onClick={() => bump(-step)} aria-label={`Restar ${formatWeight(step)} ${what}`}>
          −
        </button>
        <span aria-hidden="true">{field === 'reps' ? 'reps' : unit}</span>
        <button onClick={() => bump(step)} aria-label={`Sumar ${formatWeight(step)} ${what}`}>
          +
        </button>
      </div>
    );
  };

  async function toggle(index: number) {
    const row = rows[index];
    // Un doble toque sin querer no tilda y destilda.
    if (busy.current || (lastToggle.current.row === index && Date.now() - lastToggle.current.at < DOUBLE_TAP_MS)) return;
    busy.current = true;
    try {
      if (row.set) {
        // Destildar: la serie se borra y sus números quedan a mano para volver a tildarla.
        const sameUnit = unitOf(row.set) === unit;
        setDrafts((d) => ({ ...d, [index]: { reps: row.reps, ...(sameUnit ? { weight: row.weight } : {}) } }));
        await deleteSet(row.set.id);
        lastToggle.current = { row: index, at: Date.now() };
        onCell(null);
        return;
      }
      // Se borró el número y todavía no se escribió otro: se queda ahí, sin saltar a otro casillero.
      if (cell?.row === index && value === '') return;
      const w = repsOnly ? 0 : parseNumber(row.weight);
      const r = parseNumber(row.reps);
      if (w === null) return open(index, 'weight');
      if (r === null || r < 1) return open(index, 'reps');
      unlockAudio();
      await addSet(workout, exercise.id, w, Math.round(r), index + 1);
      lastToggle.current = { row: index, at: Date.now() };
      navigator.vibrate?.(30);
      onCell(null);
      onSaved(sets.length + 1, planned);
    } finally {
      busy.current = false;
    }
  }

  // Mientras se corrige una serie hecha, la unidad cambia solo en esa. Si no, queda para el ejercicio.
  function changeUnit(u: WeightUnit) {
    if (editing?.set) void updateSet(editing.set.id, parseNumber(value) ?? editing.set.weight, editing.set.reps, u);
    else void setWeightUnit(exercise.id, u);
  }

  // Sin peso no se puede tildar: el botón dice a dónde lleva.
  const needsWeight = !!editing && !editing.set && !repsOnly && parseNumber(editing.weight) === null;
  const cellUnit = editing?.set ? unitOf(editing.set) : unit;
  const plate = editing?.set ?? exercise;
  const typedNumber = parseNumber(value);
  const kg =
    cell?.field === 'weight' && typedNumber !== null && cellUnit !== 'kg'
      ? kgOf({ weight: typedNumber, unit: cellUnit, plateWeight: plate.plateWeight, plateUnit: plate.plateUnit })
      : null;
  const weightName = cellUnit === 'ladrillos' ? 'ladrillos' : equipment === 'mancuernas' ? 'peso de una' : 'peso';
  const subtitle = target ? targetText(target) : '';

  return (
    <section className="set-table" id={`ej-${exercise.id}`} aria-label={exercise.name}>
      <header className="set-table-head">
        <ExerciseThumb exercise={exercise} />
        <div className="set-table-name">
          <h2>{exercise.name}</h2>
          {subtitle && <span className="muted small">{subtitle}</span>}
        </div>
        <button className="more" onClick={onMenu} aria-label={`Opciones de ${exercise.name}`}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <circle cx="5" cy="12" r="1.8" />
            <circle cx="12" cy="12" r="1.8" />
            <circle cx="19" cy="12" r="1.8" />
          </svg>
        </button>
      </header>

      <div className="set-row set-labels" aria-hidden="true">
        <span>Serie</span>
        <span>Anterior</span>
        <span>{repsOnly ? '' : unit === 'ladrillos' ? 'Ladrillos' : unit}</span>
        <span>Reps</span>
        <span />
      </div>

      {rows.map((row, i) => {
        const next = current && i === nextIndex;
        const isActive = (field: Cell['field']) => cell?.row === i && cell.field === field;
        const look = (field: Cell['field']) => (isActive(field) ? 'active' : row.typed?.[field] ? 'typed' : '');
        const shown = (field: Cell['field']) => (isActive(field) ? value : row[field]) || '–';
        return (
          <Fragment key={i}>
            <div className={`set-row ${row.set ? 'done' : ''} ${next ? 'next' : ''}`}>
              <span className="num">{i + 1}</span>
              <span className="prev">{row.previous ? previousText(row.previous, repsOnly ? null : unit) : '–'}</span>
              {repsOnly ? (
                <span />
              ) : (
                <button className={`cell ${look('weight')}`} onClick={() => open(i, 'weight')} aria-label={`Peso de la serie ${i + 1}: ${shown('weight')}`}>
                  {shown('weight')}
                  {row.set && unitOf(row.set) !== unit && <small> {unitOf(row.set) === 'ladrillos' ? 'ladr.' : unitOf(row.set)}</small>}
                </button>
              )}
              <button className={`cell ${look('reps')}`} onClick={() => open(i, 'reps')} aria-label={`Repeticiones de la serie ${i + 1}: ${shown('reps')}`}>
                {shown('reps')}
              </button>
              <button className="tick" onClick={() => toggle(i)} aria-pressed={!!row.set} aria-label={row.set ? `Destildar la serie ${i + 1}` : `Tildar la serie ${i + 1}`}>
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </button>
            </div>
            {next && !cell && (
              <div className={`bumpers ${repsOnly ? 'single' : ''}`}>
                {!repsOnly && bumper(i, 'weight')}
                {bumper(i, 'reps')}
              </div>
            )}
          </Fragment>
        );
      })}

      <button className="add-set" onClick={() => setExtra(rows.length + 1 - planned)}>
        + Serie
      </button>

      {cell && editing && (
        <Keypad
          key={cellKey}
          session={cell}
          title={`Serie ${cell.row + 1}, ${cell.field === 'reps' ? 'repeticiones' : weightName}`}
          hint={
            value === ''
              ? 'escribí un número'
              : kg !== null
              ? `son ${formatKg(kg)} kg`
              : cell.field === 'weight' && plate.plateWeight && cellUnit === 'ladrillos'
                ? `de ${formatLoad(plate.plateWeight, plate.plateUnit ?? 'kg')}`
                : undefined
          }
          value={value}
          onChange={type}
          step={stepOf(cell.field, cellUnit)}
          decimal={cell.field === 'weight'}
          unit={cell.field === 'weight' && cellUnit !== 'ladrillos' ? cellUnit : undefined}
          onUnitChange={changeUnit}
          action={cell.field === 'weight' ? 'Reps' : editing.set ? 'Listo' : needsWeight ? 'Peso' : 'Tildar'}
          onAction={() => {
            if (cell.field === 'weight') open(cell.row, 'reps');
            else if (editing.set) onCell(null);
            else if (needsWeight) open(cell.row, 'weight');
            else void toggle(cell.row);
          }}
          onClose={() => onCell(null)}
        />
      )}
      {finished && <span className="sr-only">Ejercicio terminado</span>}
    </section>
  );
}
