import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Sheet } from '../components/Sheet';
import { WeekGoalSheet } from '../components/WeekGoalSheet';
import {
  hasAnySets,
  getMeta,
  getWeekGoal,
  recentWorkouts,
  setsForWorkout,
  startWorkout,
  trainedDates,
  workoutForDate,
} from '../data/db';
import { DAY_TYPES, dayTypeLabel, type DayType } from '../data/types';
import { addDays, daysBetween, formatShort, WEEK_LETTERS, weekDates, weekStart } from '../lib/dates';
import { useToday } from '../lib/useToday';
import { go } from '../router';

export function Home() {
  const t = useToday();
  const ws = weekStart(t);
  const [choosingDay, setChoosingDay] = useState(false);

  const todayWorkout = useLiveQuery(() => workoutForDate(t).then((w) => w ?? null), [t]);
  const recent = useLiveQuery(async () => {
    const list = await recentWorkouts(10);
    const withSets = await Promise.all(list.map(async (w) => ({ workout: w, sets: await setsForWorkout(w.id) })));
    return withSets.filter((x) => x.sets.length > 0);
  });

  async function start(dayType: DayType) {
    const w = await startWorkout(t, dayType);
    setChoosingDay(false);
    go(`/entreno/${w.id}`);
  }

  return (
    <div className="screen">
      <header className="top">
        <h1>Gym</h1>
      </header>

      <WeekCard weekStart={ws} today={t} />

      <BackupReminder />

      {todayWorkout ? (
        <button className="primary big" onClick={() => go(`/entreno/${todayWorkout.id}`)}>
          Seguir el entrenamiento de hoy
        </button>
      ) : (
        <button className="primary big" onClick={() => setChoosingDay(true)} disabled={todayWorkout === undefined}>
          Empezar entrenamiento
        </button>
      )}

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
                    <strong>{dayTypeLabel(workout.dayType)}</strong>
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

      {choosingDay && (
        <Sheet title="¿Qué toca hoy?" onClose={() => setChoosingDay(false)}>
          <div className="stack">
            {DAY_TYPES.map((d) => (
              <button key={d.id} className="secondary big" onClick={() => start(d.id)}>
                {d.label}
              </button>
            ))}
          </div>
        </Sheet>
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

function BackupReminder() {
  useToday(); // vuelve a calcular al abrir la app otro día
  const info = useLiveQuery(async () => {
    const last = await getMeta('lastBackupAt');
    const anySet = await hasAnySets();
    return { last: last ?? null, anySet };
  });
  if (!info || !info.anySet) return null;
  const days = info.last ? Math.floor((Date.now() - Date.parse(info.last)) / 86_400_000) : null;
  if (days !== null && days < 7) return null;
  return (
    <button className="card warning" onClick={() => go('/copia')}>
      {days === null
        ? 'Todavía no guardaste una copia de seguridad.'
        : `Hace ${days} días que no guardás una copia de seguridad.`}{' '}
      <span className="link">Guardar ahora</span>
    </button>
  );
}
