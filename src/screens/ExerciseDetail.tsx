import { useLiveQuery } from 'dexie-react-hooks';
import { LineChart } from '../components/Chart';
import { getExercise, renameExercise, setsForExercise } from '../data/db';
import { groupLabel } from '../data/types';
import { formatShort } from '../lib/dates';
import { groupByDate, summarizeSets } from '../lib/stats';
import { back } from '../router';

export function ExerciseDetail({ id }: { id: string }) {
  const exercise = useLiveQuery(() => getExercise(id).then((e) => e ?? null), [id]);
  const sets = useLiveQuery(() => setsForExercise(id), [id]);

  if (exercise === null) return <div className="screen"><p>No se encontró el ejercicio.</p></div>;
  if (!exercise || !sets) return <div className="screen" />;

  const days = groupByDate(sets);
  const points = [...days].reverse().map((d) => ({ date: d.date, value: d.volume }));

  async function rename() {
    const name = prompt('Nuevo nombre del ejercicio', exercise!.name);
    if (name) await renameExercise(exercise!.id, name);
  }

  return (
    <div className="screen">
      <header className="top">
        <button className="icon-button" onClick={() => back('/ejercicios')} aria-label="Volver">
          ←
        </button>
        <div className="top-title">
          <h1>{exercise.name}</h1>
          <span className="muted small">{groupLabel(exercise.group)}</span>
        </div>
        <button className="link" onClick={rename}>
          Renombrar
        </button>
      </header>

      <section className="card">
        <h2 className="section-title">Volumen por día</h2>
        <p className="muted small">Suma de peso × repeticiones de todas las series.</p>
        <LineChart points={points} unit="kg" />
      </section>

      <section>
        <h2 className="section-title">Historial</h2>
        {days.length === 0 && <p className="muted">Todavía no hay series de este ejercicio.</p>}
        <ul className="list">
          {days.map((d) => (
            <li key={d.date} className="history-item">
              <span className="muted small">{formatShort(d.date)}</span>
              <span>{summarizeSets(d.sets)}</span>
              <span className="muted small">
                {d.sets.length} {d.sets.length === 1 ? 'serie' : 'series'} · {Math.round(d.volume)} kg
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
