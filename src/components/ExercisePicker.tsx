import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { createExercise, listExercises, normalizeName } from '../data/db';
import { DAY_TYPES, MUSCLE_GROUPS, groupLabel, type DayType, type Exercise, type MuscleGroup } from '../data/types';
import { Sheet } from './Sheet';

/** Elegir un ejercicio que ya existe o crear uno nuevo. */
export function ExercisePicker({
  dayType,
  exclude,
  onPick,
  onClose,
}: {
  dayType: DayType;
  exclude: string[];
  onPick: (e: Exercise) => void;
  onClose: () => void;
}) {
  const dayGroups = DAY_TYPES.find((d) => d.id === dayType)?.groups ?? [];
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<MuscleGroup>(dayGroups[0] ?? 'otro');
  const all = useLiveQuery(listExercises);

  const q = normalizeName(query);
  const { ofDay, others, exact } = useMemo(() => {
    const available = (all ?? []).filter((e) => !exclude.includes(e.id) && normalizeName(e.name).includes(q));
    return {
      ofDay: available.filter((e) => dayGroups.includes(e.group)),
      others: available.filter((e) => !dayGroups.includes(e.group)),
      exact: (all ?? []).find((e) => normalizeName(e.name) === q),
    };
  }, [all, exclude, q, dayGroups]);

  async function create() {
    const e = await createExercise(query, group);
    onPick(e);
  }

  const item = (e: Exercise) => (
    <li key={e.id}>
      <button className="list-item" onClick={() => onPick(e)}>
        <span>{e.name}</span>
        <span className="muted small">{groupLabel(e.group)}</span>
      </button>
    </li>
  );

  return (
    <Sheet title="Agregar ejercicio" onClose={onClose}>
      <input
        className="search"
        placeholder="Buscar o escribir uno nuevo"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      {query.trim() && !exact && (
        <div className="create-box">
          <p className="small">
            Crear <strong>«{query.trim()}»</strong> en:
          </p>
          <div className="chips">
            {MUSCLE_GROUPS.map((g) => (
              <button key={g.id} className={`chip ${g.id === group ? 'selected' : ''}`} onClick={() => setGroup(g.id)}>
                {g.label}
              </button>
            ))}
          </div>
          <button className="primary" onClick={create}>
            Crear y agregar
          </button>
        </div>
      )}

      {exact && exclude.includes(exact.id) && <p className="muted small">«{exact.name}» ya está en este entrenamiento.</p>}

      <div className="picker-list">
        {ofDay.length > 0 && (
          <>
            <h3 className="section-title">{DAY_TYPES.find((d) => d.id === dayType)?.label}</h3>
            <ul className="list">{ofDay.map(item)}</ul>
          </>
        )}
        {others.length > 0 && (
          <>
            <h3 className="section-title">{ofDay.length > 0 ? 'Otros' : 'Ejercicios'}</h3>
            <ul className="list">{others.map(item)}</ul>
          </>
        )}
        {all && all.length === 0 && !query && (
          <p className="muted small">Todavía no hay ejercicios. Escribí el nombre del primero.</p>
        )}
      </div>
    </Sheet>
  );
}
