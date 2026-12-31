import { Fragment, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { addSet, deleteSet, lastSessionSets, setMeasure, setWeightUnit, updateSet } from '../data/db';
import { choosesLoad, equipmentOf, isRepsOnly, kgOf, loadFor, unitFor, unitOf, withLoads, type Unit, type WeightUnit } from '../data/equipment';
import type { Exercise, RoutineItem, Workout, WorkoutSet } from '../data/types';
import { unlockAudio } from '../lib/alerts';
import { loadDrafts, saveDrafts } from '../lib/drafts';
import { bumpTime, clock, isTimed, timeGoal, timeStep } from '../lib/duration';
import { LOAD_TAG, buildRows, plannedSets, plannedWithout, previousText, targetText, type Draft, type SetRow } from '../lib/setRows';
import { formatCount, formatKg, formatLoad, formatWeight } from '../lib/stats';
import { ExerciseThumb } from './ExerciseImage';
import { Keypad } from './Keypad';
import { SetTimer } from './SetTimer';
import { bumpValue, parseNumber } from './Stepper';

const DOUBLE_TAP_MS = 400;

/** De a cuánto suman y restan los botones. */
const stepOf = (field: Cell['field'], unit: Unit) => (field === 'reps' || unit === 'ladrillos' ? 1 : unit === 'lb' ? 5 : 2.5);

const bumpTimeText = (value: string, delta: number) => String(bumpTime(parseNumber(value) ?? 0, delta > 0 ? 1 : -1));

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
  insteadOf,
  sets: rawSets,
  current,
  cell,
  live,
  onCell,
  onSaved,
  onTimer,
  onLoad,
  onRows,
  onMenu,
}: {
  workout: Workout;
  exercise: Exercise;
  target?: RoutineItem;
  insteadOf?: string; // nombre del ejercicio de la rutina que reemplaza ese día
  sets: WorkoutSet[];
  current: boolean; // el que toca ahora: es el único que resalta la serie que sigue
  cell: Cell | null; // el casillero que se está escribiendo, si es de este ejercicio
  live: boolean; // se está entrenando ahora: en uno de otro día no hay nada que cronometrar
  onCell: (cell: Cell | null) => void;
  onSaved: (count: number, planned: number) => void;
  onTimer: () => void; // arranca el temporizador de una serie por tiempo
  onLoad: () => void; // elegir qué peso se anota (un lado o el total, ladrillos o peso) y cuánto pesa la barra
  onRows: (removed: number[], left: number) => void; // se sacó o se volvió a poner una serie; cuántas quedan a la vista
  onMenu: () => void;
}) {
  const lastSets = useLiveQuery(() => lastSessionSets(exercise.id, workout.date), [exercise.id, workout.date]);
  const last = withLoads(lastSets ?? [], exercise);
  const sets = withLoads(rawSets, exercise);
  const [drafts, setDrafts] = useState<Record<number, Draft>>(() => loadDrafts(workout.id, exercise.id));
  const [extra, setExtra] = useState(0);
  const [typed, setTyped] = useState<string | null>(null); // lo que se escribe en una serie ya hecha
  const [timer, setTimer] = useState<{ row: number; seconds: number } | null>(null);
  const busy = useRef(false);
  const lastToggle = useRef({ row: -1, at: 0 });
  useEffect(() => {
    if (Object.keys(drafts).length > 0) saveDrafts(workout.id, exercise.id, drafts);
  }, [drafts, workout.id, exercise.id]);

  const equipment = equipmentOf(exercise);
  const unit = unitFor(exercise);
  const repsOnly = isRepsOnly(exercise);
  const load = loadFor(exercise);
  const hasLoad = choosesLoad(exercise);
  // En estos es común que sea por tiempo: se cambia tocando el título de la columna. En los demás, desde los tres puntos.
  const canSwitch = repsOnly || !!exercise.measure || exercise.group === 'abdominales' || exercise.group === 'movilidad';
  const removed = workout.removedRows?.[exercise.id] ?? [];
  const base = plannedSets(target, last);
  const planned = plannedWithout(base, removed, rawSets);
  const timed = isTimed(exercise, { target, last });
  const goal = target && timed ? { ...target, reps: timeGoal(exercise, target.reps) } : target;
  const rows = buildRows({ sets, last, target: goal, count: base + extra, unit, drafts, timed, load, removed });
  const visible = rows.flatMap((r, i) => (r.removed ? [] : [i]));
  const numberOf = (row: number) => visible.indexOf(row) + 1; // las que se ven van numeradas de corrido
  const finished = sets.length >= planned;
  const nextIndex = rows.findIndex((r) => !r.set && !r.removed);

  const editing = cell ? rows[cell.row] : undefined;
  // Mientras se escribe se ve tal cual, aunque esté vacío.
  const draftKey = (field: Cell['field']): keyof Draft => (field === 'reps' && timed ? 'seconds' : field);
  const written = cell && (editing?.set ? typed : drafts[cell.row]?.[draftKey(cell.field)]);
  const value = cell && editing ? (written ?? editing[cell.field]) : '';

  function removeRow(index: number) {
    onCell(null);
    const left = visible.length - 1;
    // La última de las agregadas a mano se va sola; las demás quedan anotadas para no correr a las otras.
    if (left > 0 && index >= base && index === rows.length - 1) setExtra(index - base);
    else onRows([...removed, index], left);
  }
  function addRow() {
    if (removed.length > 0) onRows(removed.slice(0, -1), visible.length + 1); // vuelve la última que se sacó
    else setExtra(rows.length + 1 - base);
  }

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

  const draft = (row: number, field: Cell['field'], v: string) => setDrafts((d) => ({ ...d, [row]: { ...d[row], [draftKey(field)]: v } }));

  function type(v: string) {
    if (!cell) return;
    if (editing?.set) setTyped(v);
    else draft(cell.row, cell.field, v);
  }

  // El − y el + de la serie que toca, debajo de su renglón.
  const bumper = (row: number, field: Cell['field']) => {
    const time = field === 'reps' && timed;
    const step = time ? timeStep(parseNumber(rows[row].reps) ?? 0) : stepOf(field, unit);
    const bump = (delta: number) => draft(row, field, time ? bumpTimeText(rows[row].reps, delta) : bumpValue(rows[row][field], delta, field === 'reps' ? 1 : 0));
    const what = time ? 'segundos' : field === 'reps' ? 'repeticiones' : unit === 'ladrillos' ? 'ladrillos' : unit;
    return (
      <div className="bumper" role="group" aria-label={time ? 'Tiempo' : field === 'reps' ? 'Repeticiones' : 'Peso'}>
        <button onClick={() => bump(-step)} aria-label={`Restar ${formatWeight(step)} ${what}`}>
          −
        </button>
        <span aria-hidden="true">{time ? `${step} s` : field === 'reps' ? 'reps' : unit}</span>
        <button onClick={() => bump(step)} aria-label={`Sumar ${formatWeight(step)} ${what}`}>
          +
        </button>
      </div>
    );
  };

  /** Un ejercicio por tiempo puede no llevar peso, aunque sea de discos: vacío es sin peso. */
  const weightIn = (row: SetRow) => (repsOnly ? 0 : (parseNumber(row.weight) ?? (timed ? 0 : null)));

  // Tocar el tiempo de una serie sin hacer arranca el temporizador.
  function startTimer(index: number) {
    const seconds = Math.round(parseNumber(rows[index].reps) ?? 0);
    if (seconds < 1) return open(index, 'reps');
    unlockAudio();
    onCell(null);
    onTimer();
    setTimer({ row: index, seconds });
  }

  async function saveTimed(index: number, seconds: number) {
    setTimer(null);
    await addSet(workout, exercise.id, weightIn(rows[index]) ?? 0, seconds, index + 1, true);
    onSaved(sets.length + 1, planned);
  }

  async function toggle(index: number) {
    const row = rows[index];
    // Un doble toque sin querer no tilda y destilda.
    if (busy.current || (lastToggle.current.row === index && Date.now() - lastToggle.current.at < DOUBLE_TAP_MS)) return;
    busy.current = true;
    try {
      if (row.set) {
        // Destildar: la serie se borra y sus números quedan a mano para volver a tildarla.
        const sameUnit = unitOf(row.set) === unit;
        const count = row.set.timed ? { seconds: row.reps } : { reps: row.reps };
        setDrafts((d) => ({ ...d, [index]: { ...count, ...(sameUnit ? { weight: row.weight } : {}) } }));
        await deleteSet(row.set.id);
        lastToggle.current = { row: index, at: Date.now() };
        onCell(null);
        return;
      }
      // Se borró el número y todavía no se escribió otro: se queda ahí, sin saltar a otro casillero.
      if (cell?.row === index && value === '') return;
      const w = weightIn(row);
      const r = parseNumber(row.reps);
      if (w === null) return open(index, 'weight');
      if (r === null || r < 1) return open(index, 'reps');
      unlockAudio();
      await addSet(workout, exercise.id, w, Math.round(r), index + 1, timed);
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
  const needsWeight = !!editing && !editing.set && weightIn(editing) === null;
  const cellUnit = editing?.set ? unitOf(editing.set) : unit;
  const plate = editing?.set ?? exercise;
  const cellLoad = editing?.set ? editing.set.load : load;
  const typedNumber = parseNumber(value);
  const kg =
    cell?.field === 'weight' && typedNumber !== null && (cellUnit !== 'kg' || cellLoad === 'lado')
      ? kgOf({ ...plate, load: cellLoad, weight: typedNumber, unit: cellUnit })
      : null;
  const weightName =
    cellUnit === 'ladrillos' ? 'ladrillos' : equipment === 'mancuernas' ? 'peso de una' : !hasLoad ? 'peso' : cellLoad === 'lado' ? 'peso de un lado' : 'peso total';

  // Lo que suman los dos lados y la barra en la serie que toca.
  const bar = exercise.barWeight ? formatLoad(exercise.barWeight, exercise.barUnit ?? 'kg') : '';
  const totalLine = (row: SetRow) => {
    const weight = parseNumber(row.weight);
    if (load !== 'lado' || weight === null) return null;
    const total = kgOf({ weight, unit, load, barWeight: exercise.barWeight, barUnit: exercise.barUnit })!;
    const parts = `${formatWeight(weight)} de cada lado${bar && ` + ${equipment === 'barra' ? 'barra' : 'máquina'} de ${bar}`}`;
    return (
      <p className="load-total">
        Total: <strong>{formatKg(total)} kg</strong> <span className="muted">({parts})</span>
        {!bar && equipment === 'barra' && (
          <button className="link" onClick={onLoad}>
            Falta la barra: ¿cuánto pesa?
          </button>
        )}
      </p>
    );
  };
  const subtitle = goal ? targetText(goal) : '';
  const cellTimed = editing?.set ? !!editing.set.timed : timed; // lo que se escribe son segundos

  return (
    <section className={`set-table ${timed ? 'timed' : ''}`} id={`ej-${exercise.id}`} aria-label={exercise.name}>
      <header className="set-table-head">
        <ExerciseThumb exercise={exercise} />
        <div className="set-table-name">
          <h2>{exercise.name}</h2>
          {subtitle && <span className="muted small">{subtitle}</span>}
          {insteadOf && <span className="muted small block">En lugar de {insteadOf}</span>}
        </div>
        <button className="more" onClick={onMenu} aria-label={`Opciones de ${exercise.name}`}>
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <circle cx="5" cy="12" r="1.8" />
            <circle cx="12" cy="12" r="1.8" />
            <circle cx="19" cy="12" r="1.8" />
          </svg>
        </button>
      </header>

      <div className="set-row set-labels">
        <span aria-hidden="true">Serie</span>
        <span aria-hidden="true">Anterior</span>
        {hasLoad || equipment === 'ladrillos' ? (
          <button
            className="switch-count"
            onClick={() => {
              onCell(null);
              onLoad();
            }}
            aria-label={`Se anota ${!hasLoad ? (unit === 'ladrillos' ? 'la cantidad de ladrillos' : 'el peso') : load === 'lado' ? 'el peso de un lado' : 'el peso total'}. Cambiar`}
          >
            {unit === 'ladrillos' ? 'Ladrillos' : unit} {hasLoad && (load === 'lado' ? (timed ? '/lado' : 'por lado') : 'total')}
          </button>
        ) : (
          <span aria-hidden="true">{repsOnly ? '' : unit}</span>
        )}
        {timed || canSwitch ? (
          <button
            className="switch-count"
            onClick={() => {
              onCell(null);
              void setMeasure(exercise.id, timed ? 'reps' : 'tiempo');
            }}
            aria-label={timed ? 'Se cuenta por tiempo. Pasar a repeticiones' : 'Se cuentan repeticiones. Pasar a tiempo'}
          >
            {timed ? 'Tiempo' : 'Reps'}
            <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
              <path d="M4 8h15l-4-4M20 16H5l4 4" />
            </svg>
          </button>
        ) : (
          <span aria-hidden="true">Reps</span>
        )}
        <span />
      </div>

      {rows.map((row, i) => {
        if (row.removed) return null;
        const number = numberOf(i);
        const next = current && i === nextIndex;
        const isActive = (field: Cell['field']) => cell?.row === i && cell.field === field;
        const look = (field: Cell['field']) => (isActive(field) ? 'active' : row.typed?.[field] ? 'typed' : '');
        // Por tiempo y sin peso: el 0 no se muestra.
        const noLoad = (field: Cell['field']) => timed && field === 'weight' && row.weight === '0';
        const shown = (field: Cell['field']) => (isActive(field) ? value : noLoad(field) ? '' : row[field]) || '–';
        const rowTimed = row.set ? !!row.set.timed : timed;
        const count = isActive('reps') ? shown('reps') : formatCount({ reps: Number(row.reps), timed: rowTimed ? 1 : undefined });
        const runs = timed && live && !row.set; // al tocarlo arranca el temporizador
        return (
          <Fragment key={i}>
            <div className={`set-row ${row.set ? 'done' : ''} ${next ? 'next' : ''}`}>
              <span className="num">{number}</span>
              <span className="prev">{row.previous ? previousText(row.previous, repsOnly ? null : unit, load) : '–'}</span>
              {repsOnly ? (
                <span />
              ) : (
                <button className={`cell ${look('weight')}`} onClick={() => open(i, 'weight')} aria-label={`Peso de la serie ${number}: ${shown('weight')}`}>
                  {shown('weight')}
                  {hasLoad && row.set?.load && row.set.load !== load && !noLoad('weight') && <small>{LOAD_TAG[row.set.load]}</small>}
                  {row.set && unitOf(row.set) !== unit && <small> {unitOf(row.set) === 'ladrillos' ? 'ladr.' : unitOf(row.set)}</small>}
                </button>
              )}
              <button
                className={`cell ${look('reps')}`}
                onClick={() => (runs && !isActive('reps') ? startTimer(i) : open(i, 'reps'))}
                aria-label={`${rowTimed ? 'Tiempo' : 'Repeticiones'} de la serie ${number}: ${count}${runs ? '. Arrancar el temporizador' : ''}`}
              >
                {runs && !isActive('reps') && (
                  <svg className="play" viewBox="0 0 10 12" width="10" height="12" aria-hidden="true">
                    <path d="M0 0l10 6-10 6z" />
                  </svg>
                )}
                {count}
                {row.set && timed && !rowTimed && <small> reps</small>}
              </button>
              <button className="tick" onClick={() => toggle(i)} aria-pressed={!!row.set} aria-label={row.set ? `Destildar la serie ${number}` : `Tildar la serie ${number}`}>
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </button>
              {!row.set && (
                <button className="remove-set" onClick={() => removeRow(i)} aria-label={`Sacar la serie ${number}`}>
                  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              )}
            </div>
            {next && !cell && (
              <>
                <div className={`bumpers ${repsOnly ? 'single' : ''}`}>
                  {!repsOnly && bumper(i, 'weight')}
                  {bumper(i, 'reps')}
                </div>
                {totalLine(row)}
              </>
            )}
          </Fragment>
        );
      })}

      <button className="add-set" onClick={addRow}>
        + Serie
      </button>

      {timer && rows[timer.row] && (
        <SetTimer
          title={exercise.name}
          subtitle={`Serie ${numberOf(timer.row)} de ${visible.length}`}
          seconds={timer.seconds}
          onDone={(seconds) => void saveTimed(timer.row, seconds)}
          onWrite={() => {
            setTimer(null);
            open(timer.row, 'reps');
          }}
          onCancel={() => setTimer(null)}
        />
      )}

      {cell && editing && (
        <Keypad
          key={cellKey}
          session={cell}
          title={`Serie ${numberOf(cell.row)}, ${cell.field === 'weight' ? weightName : cellTimed ? 'tiempo en segundos' : 'repeticiones'}`}
          hint={
            value === ''
              ? 'escribí un número'
              : cell.field === 'reps' && cellTimed && typedNumber !== null && typedNumber >= 60
              ? `son ${clock(typedNumber)}`
              : kg !== null
              ? `son ${formatKg(kg)} kg${cellLoad === 'lado' ? ' en total' : ''}`
              : cell.field === 'weight' && plate.plateWeight && cellUnit === 'ladrillos'
                ? `de ${formatLoad(plate.plateWeight, plate.plateUnit ?? 'kg')}`
                : undefined
          }
          value={value}
          onChange={type}
          bumpBy={cell.field === 'reps' && cellTimed ? bumpTimeText : undefined}
          step={cell.field === 'reps' && cellTimed ? timeStep(typedNumber ?? 0) : stepOf(cell.field, cellUnit)}
          decimal={cell.field === 'weight'}
          unit={cell.field === 'weight' && cellUnit !== 'ladrillos' ? cellUnit : undefined}
          onUnitChange={changeUnit}
          action={cell.field === 'weight' ? (cellTimed ? 'Tiempo' : 'Reps') : editing.set ? 'Listo' : needsWeight ? 'Peso' : 'Tildar'}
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
