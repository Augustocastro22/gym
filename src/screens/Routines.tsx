import { useLiveQuery } from 'dexie-react-hooks';
import { ShareRoutineButton } from '../components/ShareRoutineButton';
import { listExercises, listRoutines } from '../data/db';
import { groupsLabel } from '../data/types';
import { go } from '../router';

/** `created`: rutinas recién creadas, para ofrecer compartirlas. */
export function Routines({ created }: { created: string[] }) {
  const routines = useLiveQuery(listRoutines);
  const exercises = useLiveQuery(async () => new Map((await listExercises()).map((e) => [e.id, e])));

  const justCreated = routines?.filter((r) => created.includes(r.id)) ?? [];

  return (
    <div className="screen">
      <header className="top">
        <h1>Rutinas</h1>
      </header>

      {justCreated.length > 0 && (
        <section className="message stack">
          <strong>{justCreated.length === 1 ? 'Rutina guardada' : 'Rutinas guardadas'}</strong>
          <span className="muted small">Si querés pasársela a otra persona, mandale un enlace.</span>
          {justCreated.map((r) => (
            <ShareRoutineButton key={r.id} routine={r} big />
          ))}
        </section>
      )}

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
              <li key={r.id} className="routine-row">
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
                <ShareRoutineButton routine={r} />
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
