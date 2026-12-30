import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { PastDaySheet } from '../components/PastDaySheet';
import { StartWorkoutSheet } from '../components/StartWorkoutSheet';
import { WeekGoalSheet } from '../components/WeekGoalSheet';
import {
  getWeekGoal,
  recentWorkouts,
  setsForWorkout,
  startWorkout,
  trainedDates,
  workoutForDate,
} from '../data/db';
import { groupsLabel, type MuscleGroup, type Routine } from '../data/types';
import { addDays, daysBetween, formatShort, WEEK_LETTERS, weekDates, weekStart } from '../lib/dates';
import { useToday } from '../lib/useToday';
import { go } from '../router';

export function Home() {
  const t = useToday();
  const ws = weekStart(t);
  const [starting, setStarting] = useState<string | null>(null); // fecha del entrenamiento que se está por empezar
  const [pickingDay, setPickingDay] = useState(false);

  const todayWorkout = useLiveQuery(() => workoutForDate(t).then((w) => w ?? null), [t]);
  const recent = useLiveQuery(async () => {
    const list = await recentWorkouts(10);
    const withSets = await Promise.all(list.map(async (w) => ({ workout: w, sets: await setsForWorkout(w.id) })));
    return withSets.filter((x) => x.sets.length > 0);
  });

  async function start(groups: MuscleGroup[], routine?: Routine) {
    if (!starting) return;
    const w = await startWorkout(starting, groups, routine?.id);
    setStarting(null);
    go(`/entreno/${w.id}`);
  }

  async function pickPastDay(date: string) {
    const existing = await workoutForDate(date);
    setPickingDay(false);
    if (existing) go(`/entreno/${existing.id}`);
    else setStarting(date);
  }

  return (
    <div className="screen">
      <header className="top">
        <h1>Gym</h1>
      </header>

      <WeekCard weekStart={ws} today={t} />

      {todayWorkout ? (
        <button className="primary big" onClick={() => go(`/entreno/${todayWorkout.id}`)}>
          Seguir el entrenamiento de hoy
        </button>
      ) : (
        <button className="primary big" onClick={() => setStarting(t)} disabled={todayWorkout === undefined}>
          Empezar entrenamiento
        </button>
      )}
      <button className="link" onClick={() => setPickingDay(true)}>
        Cargar un día que ya pasó
      </button>

      <section>
        <h2 className="section-title">Últimos entrenamientos</h2>
        {recent && recent.length === 0 && <p className="muted">Todavía no cargaste ningún entrenamiento.</p>}
        <ul className="list">
          {recent?.map(({ workout, sets }) => {
            const exercises = new Set(sets.map((s) => s.exerciseId)).size;
            return (
              <li key={workout.id}>
                <button className="list-item" onClick={() => go(`/entreno/${workout.id}`)}>
                  <span>
                    <strong>{groupsLabel(workout.groups)}</strong>
                    <span className="muted small block">
                      {exercises} {exercises === 1 ? 'ejercicio' : 'ejercicios'} · {sets.length}{' '}
                      {sets.length === 1 ? 'serie' : 'series'}
                    </span>
                  </span>
                  <span className="muted small">{formatShort(workout.date)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {pickingDay && <PastDaySheet today={t} onPick={pickPastDay} onClose={() => setPickingDay(false)} />}
      {starting && (
        <StartWorkoutSheet
          pastDate={starting < t ? starting : undefined}
          onStart={start}
          onClose={() => setStarting(null)}
        />
      )}
    </div>
  );
}

function WeekCard({ weekStart: ws, today: t }: { weekStart: string; today: string }) {
  const [editing, setEditing] = useState(false);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const goal = useLiveQuery(() => getWeekGoal(ws).then((g) => g ?? null), [ws]);
  const trained = useLiveQuery(() => trainedDates(ws, addDays(ws, 6)), [ws]);

  if (goal === undefined || trained === undefined) return <div className="card week-card placeholder" />;

  const done = trained.size;
  const askGoal = goal === null && dismissed !== ws;
  const days = weekDates(ws);

  return (
    <div className="card week-card">
      <div className="week-head">
        <span className="muted small">Esta semana</span>
        <button className="link" onClick={() => setEditing(true)}>
          {goal ? 'Cambiar meta' : 'Poner meta'}
        </button>
      </div>

      {goal ? (
        <>
          <p className="week-count">
            <strong>{done}</strong> de {goal.days} {goal.days === 1 ? 'día' : 'días'}
          </p>
          <div className="progress">
            <div className="progress-fill" style={{ width: `${Math.min(100, (done / goal.days) * 100)}%` }} />
          </div>
          <p className="small week-message">{weekMessage(done, goal.days, daysBetween(t, addDays(ws, 6)) + 1)}</p>
        </>
      ) : (
        <p className="week-count">
          <strong>{done}</strong> {done === 1 ? 'día' : 'días'}
        </p>
      )}

      <div className="week-days">
        {days.map((d, i) => (
          <div key={d} className={`day ${trained.has(d) ? 'done' : ''} ${d === t ? 'today' : ''}`}>
            {WEEK_LETTERS[i]}
          </div>
        ))}
      </div>

      {(askGoal || editing) && (
        <WeekGoalSheet
          weekStart={ws}
          current={goal?.days}
          onClose={() => {
            setEditing(false);
            setDismissed(ws);
          }}
        />
      )}
    </div>
  );
}

function weekMessage(done: number, goal: number, daysLeft: number): string {
  if (done >= goal) return done > goal ? `¡Meta superada! Vas ${done - goal} por encima.` : '¡Meta cumplida!';
  const missing = goal - done;
  const text = `Te ${missing === 1 ? 'falta 1 día' : `faltan ${missing} días`}`;
  if (missing > daysLeft) return `${text} y quedan ${daysLeft} en la semana.`;
  return `${text}.`;
}
