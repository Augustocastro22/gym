import { useLiveQuery } from 'dexie-react-hooks';
import { SharePlanButton } from '../components/SharePlanButton';
import { listExercises, listRoutines } from '../data/db';
import { daysLabel, groupPlans } from '../data/plans';
import { go } from '../router';

/** `created`: días recién creados, para ofrecer compartir su rutina. */
export function Routines({ created }: { created: string[] }) {
  const plans = useLiveQuery(async () => groupPlans(await listRoutines()));
  const exercises = useLiveQuery(async () => new Map((await listExercises()).map((e) => [e.id, e])));

  const justCreated = plans?.filter((p) => p.days.some((d) => created.includes(d.id))) ?? [];

  return (
    <div className="screen">
      <header className="top">
        <h1>Rutinas</h1>
      </header>

      {justCreated.length > 0 && (
        <section className="message stack">
          <strong>Rutina guardada</strong>
          <span className="muted small">Si querés pasársela a otra persona, mandale un enlace.</span>
          {justCreated.map((p) => (
            <SharePlanButton key={p.key} plan={p} big />
          ))}
        </section>
      )}

      <div className="stack">
        <button className="primary big" onClick={() => go('/importar')}>
          Cargar desde fotos o un documento
        </button>
        <button className="secondary big" onClick={() => go('/rutina/nueva')}>
          Armar una rutina
        </button>
      </div>

      <section className="stack">
        <h2 className="section-title">Tus rutinas</h2>
        {plans && plans.length === 0 && (
          <p className="muted">
            Todavía no tenés rutinas. Con una rutina, al empezar el entrenamiento ya aparecen los ejercicios con sus
            series y repeticiones.
          </p>
        )}
        {plans?.map((p) => (
          <article key={p.key} className="plan">
            <header className="plan-head">
              <h3>Rutina de {daysLabel(p.days.length)}</h3>
              <SharePlanButton plan={p} />
            </header>
            <ul>
              {p.days.map((d) => (
                <li key={d.id}>
                  <button className="plan-day" onClick={() => go(`/rutina/${d.id}`)}>
                    <strong>{d.name}</strong>
                    <span className="muted small plan-exercises">
                      {d.items.length} {d.items.length === 1 ? 'ejercicio' : 'ejercicios'}
                      {d.items.length > 0 && ' · '}
                      {d.items.flatMap((i) => exercises?.get(i.exerciseId)?.name ?? []).join(', ')}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <button className="link plan-add" onClick={() => go(`/rutina/nueva/${p.days[0].id}`)}>
              + Agregar un día
            </button>
          </article>
        ))}
      </section>
    </div>
  );
}
