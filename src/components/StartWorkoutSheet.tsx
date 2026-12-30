import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { deleteCombo, listCombos, listRoutines, saveCombo } from '../data/db';
import { groupPlans } from '../data/plans';
import { groupsLabel, sameGroups, type MuscleGroup, type Routine } from '../data/types';
import { formatShort } from '../lib/dates';
import { GroupChips } from './GroupChips';
import { RestPicker } from './RestPicker';
import { Sheet } from './Sheet';

/** Elegir qué se entrena (o qué se entrenó, si se carga un día que ya pasó): una combinación guardada, o músculos sueltos combinados. */
export function StartWorkoutSheet({
  pastDate,
  onStart,
  onClose,
}: {
  pastDate?: string;
  onStart: (groups: MuscleGroup[], routine?: Routine) => void;
  onClose: () => void;
}) {
  const combos = useLiveQuery(listCombos);
  const routines = useLiveQuery(async () => groupPlans(await listRoutines()).flatMap((p) => p.days));
  const [groups, setGroups] = useState<MuscleGroup[]>([]);
  const [save, setSave] = useState(false);
  const [editing, setEditing] = useState(false);

  const alreadySaved = combos?.some((c) => sameGroups(c.groups, groups)) ?? false;

  async function startCustom() {
    if (save && !alreadySaved) await saveCombo(groups);
    onStart(groups);
  }

  return (
    <Sheet title={pastDate ? `¿Qué entrenaste el ${formatShort(pastDate)}?` : '¿Qué entrenás hoy?'} onClose={onClose}>
      {!pastDate && <RestPicker />}

      {routines && routines.length > 0 && (
        <section className="stack">
          <h3 className="section-title">Tus rutinas</h3>
          {routines.map((r) => (
            <button key={r.id} className="secondary big routine-button" onClick={() => onStart(r.groups, r)}>
              <span>{r.name}</span>
              <span className="muted small">
                {r.items.length} {r.items.length === 1 ? 'ejercicio' : 'ejercicios'}
              </span>
            </button>
          ))}
        </section>
      )}

      {combos && combos.length > 0 && (
        <section className="stack">
          <div className="row-between">
            <h3 className="section-title">Tus combinaciones</h3>
            <button className="link small" onClick={() => setEditing(!editing)}>
              {editing ? 'Listo' : 'Editar'}
            </button>
          </div>
          {combos.map((c) => (
            <div key={c.id} className="combo-row">
              <button className="secondary big" onClick={() => !editing && onStart(c.groups)} disabled={editing}>
                {groupsLabel(c.groups)}
              </button>
              {editing && (
                <button
                  className="icon-button"
                  onClick={() => deleteCombo(c.id)}
                  aria-label={`Borrar la combinación ${groupsLabel(c.groups)}`}
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </section>
      )}

      <section className="stack">
        <h3 className="section-title">{combos?.length ? 'O elegí los músculos' : 'Elegí los músculos'}</h3>
        <GroupChips value={groups} onChange={setGroups} />
        {groups.length > 0 && (
          <>
            {!alreadySaved && (
              <label className="check">
                <input type="checkbox" checked={save} onChange={(e) => setSave(e.target.checked)} />
                Guardar «{groupsLabel(groups)}» en mis combinaciones
              </label>
            )}
            <button className="primary big" onClick={startCustom}>
              {pastDate ? 'Cargar' : 'Empezar'}: {groupsLabel(groups)}
            </button>
          </>
        )}
      </section>
    </Sheet>
  );
}
