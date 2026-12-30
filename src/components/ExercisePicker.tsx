import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { createExercise, listExercises, normalizeName } from '../data/db';
import { equipmentOf, guessEquipment, type Equipment } from '../data/equipment';
import { MUSCLE_GROUPS, groupLabel, type Exercise, type MuscleGroup } from '../data/types';
import { EquipmentIcon } from './EquipmentIcon';
import { EquipmentOptions } from './EquipmentOptions';
import { Sheet } from './Sheet';

/**
 * Elegir un ejercicio que ya existe o crear uno nuevo.
 * Muestra los ejercicios de los músculos del día; al buscar, aparecen también los demás.
 */
export function ExercisePicker({
  groups,
  exclude,
  onPick,
  onClose,
  initialQuery = '',
  initialGroup,
}: {
  initialQuery?: string;
  initialGroup?: MuscleGroup;
  groups: MuscleGroup[];
  exclude: string[];
  onPick: (e: Exercise) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [newGroup, setNewGroup] = useState<MuscleGroup>(initialGroup ?? groups[0] ?? 'otro');
  const [newEquipment, setNewEquipment] = useState<Equipment | null>(null); // null: lo que diga el nombre
  const [creating, setCreating] = useState(false);
  const all = useLiveQuery(listExercises);

  const q = normalizeName(query);
  const searching = q.length > 0;
  const available = (all ?? []).filter((e) => !exclude.includes(e.id) && normalizeName(e.name).includes(q));
  const exact = (all ?? []).find((e) => normalizeName(e.name) === q);

  // Sin músculos elegidos, o buscando, se muestran todos los grupos.
  const shownGroups = MUSCLE_GROUPS.filter((g) => groups.length === 0 || groups.includes(g.id));
  const others = searching && groups.length > 0 ? available.filter((e) => !groups.includes(e.group)) : [];

  async function create() {
    const e = await createExercise(query, newGroup, newEquipment ?? undefined);
    onPick(e);
  }

  const item = (e: Exercise, showGroup: boolean) => (
    <li key={e.id}>
      <button className="list-item" onClick={() => onPick(e)}>
        <span className="with-icon">
          <EquipmentIcon type={equipmentOf(e)} />
          {e.name}
        </span>
        {showGroup && <span className="muted small">{groupLabel(e.group)}</span>}
      </button>
    </li>
  );

  return (
    <Sheet title="Agregar ejercicio" onClose={onClose}>
      <input
        className="search"
        placeholder="Buscar o escribir uno nuevo"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setCreating(false);
        }}
        enterKeyHint="search"
      />

      {exact && exclude.includes(exact.id) && <p className="muted small">«{exact.name}» ya está en este entrenamiento.</p>}

      <div className="picker-list">
        {shownGroups.map((g) => {
          const list = available.filter((e) => e.group === g.id);
          if (list.length === 0) return null;
          return (
            <section key={g.id}>
              <h3 className="section-title">{g.label}</h3>
              <ul className="list">{list.map((e) => item(e, false))}</ul>
            </section>
          );
        })}
        {others.length > 0 && (
          <section>
            <h3 className="section-title">Otros músculos</h3>
            <ul className="list">{others.map((e) => item(e, true))}</ul>
          </section>
        )}
        {groups.length > 0 && !searching && (
          <p className="muted small">Para un ejercicio de otro músculo, buscalo por nombre.</p>
        )}
      </div>

      {searching && !exact && (
        <div className="create-box">
          {available.length > 0 && !creating ? (
            <button className="link" onClick={() => setCreating(true)}>
              + Crear «{query.trim()}» como ejercicio nuevo
            </button>
          ) : (
            <>
              <p className="small">
                Crear <strong>«{query.trim()}»</strong> en:
              </p>
              <div className="chips">
                {MUSCLE_GROUPS.map((g) => (
                  <button
                    key={g.id}
                    className={`chip ${g.id === newGroup ? 'selected' : ''}`}
                    onClick={() => setNewGroup(g.id)}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
              <p className="small">¿Con qué se hace?</p>
              <EquipmentOptions value={newEquipment ?? guessEquipment(query)} onChange={setNewEquipment} />
              <button className="primary" onClick={create}>
                Crear y agregar
              </button>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}
