import { useLiveQuery } from 'dexie-react-hooks';
import { EquipmentIcon } from '../components/EquipmentIcon';
import { NameSuggestions } from '../components/NameSuggestions';
import { allSets, listExercises } from '../data/db';
import { equipmentOf } from '../data/equipment';
import { MUSCLE_GROUPS } from '../data/types';
import { formatShort } from '../lib/dates';
import { go } from '../router';

export function Exercises() {
  const exercises = useLiveQuery(listExercises);
  const lastDates = useLiveQuery(async () => {
    const map = new Map<string, string>();
    for (const s of await allSets()) {
      const d = map.get(s.exerciseId);
      if (!d || s.date > d) map.set(s.exerciseId, s.date);
    }
    return map;
  });

  if (!exercises || !lastDates) return <div className="screen" />;

  return (
    <div className="screen">
      <header className="top">
        <h1>Avance</h1>
      </header>
      <NameSuggestions />
      {lastDates.size === 0 && (
        <p className="muted">Cuando cargues tu primer entrenamiento, acá vas a ver el avance de cada ejercicio.</p>
      )}
      {MUSCLE_GROUPS.map((g) => {
        // Solo los ejercicios que ya hiciste alguna vez.
        const list = exercises.filter((e) => e.group === g.id && lastDates.has(e.id));
        if (list.length === 0) return null;
        return (
          <section key={g.id}>
            <h2 className="section-title">{g.label}</h2>
            <ul className="list">
              {list.map((e) => {
                const d = lastDates.get(e.id);
                return (
                  <li key={e.id}>
                    <button className="list-item" onClick={() => go(`/ejercicio/${e.id}`)}>
                      <span className="with-icon">
                        <EquipmentIcon type={equipmentOf(e)} />
                        {e.name}
                      </span>
                      <span className="muted small">{d && formatShort(d)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
