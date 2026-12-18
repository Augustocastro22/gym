import { useLiveQuery } from 'dexie-react-hooks';
import { listExercises, listRoutines } from '../data/db';
import { groupsLabel } from '../data/types';
import { go } from '../router';

export function Routines() {
  const routines = useLiveQuery(listRoutines);
  const exercises = useLiveQuery(async () => new Map((await listExercises()).map((e) => [e.id, e])));

  return (
    <div className="screen">
      <header className="top">
        <h1>Rutinas</h1>
      </header>

      <div className="stack">
        <button className="primary big" onClick={() => go('/importar')}>
          Cargar desde una foto o texto
        </button>
        <button className="secondary big" onClick={() => go('/rutina/nueva')}>
          Armar una rutina
        </button>
      </div>

      <section>
        <h2 className="section-title">Tus rutinas</h2>
        {routines && routines.length === 0 && (
          <p className="muted">
            Todavía no tenés rutinas. Con una rutina, al empezar el entrenamiento ya aparecen los ejercicios con sus
            series y repeticiones.
          </p>
        )}
        <ul className="list">
          {routines?.map((r) => {
            const names = r.items
              .map((i) => exercises?.get(i.exerciseId)?.name)
              .filter(Boolean)
              .slice(0, 3)
              .join(', ');
            return (
              <li key={r.id}>
                <button className="list-item" onClick={() => go(`/rutina/${r.id}`)}>
                  <span>
                    <strong>{r.name}</strong>
                    <span className="muted small block">
                      {r.items.length} {r.items.length === 1 ? 'ejercicio' : 'ejercicios'}
                      {r.groups.length > 0 && ` · ${groupsLabel(r.groups)}`}
                    </span>
                    {names && <span className="muted small block">{names}{r.items.length > 3 ? '…' : ''}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
