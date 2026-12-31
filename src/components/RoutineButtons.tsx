import { useLiveQuery } from 'dexie-react-hooks';
import { listRoutines } from '../data/db';
import { groupPlans } from '../data/plans';
import type { Routine } from '../data/types';

/** Los días de las rutinas guardadas, para elegir uno. */
export function RoutineButtons({ title, current, onPick }: { title?: string; current?: string; onPick: (routine: Routine) => void }) {
  const routines = useLiveQuery(async () => groupPlans(await listRoutines()).flatMap((p) => p.days));
  if (!routines || routines.length === 0) return null;
  return (
    <section className="stack">
      {title && <h3 className="section-title">{title}</h3>}
      {routines.map((r) => (
        <button key={r.id} className="secondary big routine-button" disabled={r.id === current} onClick={() => onPick(r)}>
          <span>{r.name}</span>
          <span className="muted small">
            {r.id === current ? 'La de ahora' : `${r.items.length} ${r.items.length === 1 ? 'ejercicio' : 'ejercicios'}`}
          </span>
        </button>
      ))}
    </section>
  );
}
