import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { listExercises, type RoutineDraft } from '../data/db';
import { equipmentOf } from '../data/equipment';
import { groupsLabel, type Exercise, type MuscleGroup } from '../data/types';
import { isTimed, withTimeUnit } from '../lib/duration';
import { newId } from '../lib/ids';
import { EquipmentIcon } from './EquipmentIcon';
import { ExercisePicker } from './ExercisePicker';
import { GroupChips } from './GroupChips';

/** Un renglón de la rutina mientras se edita. Puede no tener ejercicio todavía (si vino de una foto). */
export interface DraftItem {
  key: string;
  exerciseId: string | null;
  readName?: string; // nombre leído de la foto o del texto
  raw?: string; // renglón completo leído
  guessGroup?: MuscleGroup;
  sets: number | null;
  reps: string;
}

export interface Draft {
  key: string;
  name: string;
  groups: MuscleGroup[];
  items: DraftItem[];
}

export function emptyItem(exerciseId: string, sets: number | null = 4, reps = '10'): DraftItem {
  return { key: newId(), exerciseId, sets, reps };
}

/** Lo que se guarda: solo los renglones que tienen ejercicio elegido. */
export function toRoutineDraft(d: Draft): RoutineDraft {
  return {
    name: d.name.trim() || groupsLabel(d.groups),
    groups: d.groups,
    items: d.items
      .filter((i): i is DraftItem & { exerciseId: string } => i.exerciseId !== null)
      .map((i) => ({ exerciseId: i.exerciseId, sets: i.sets, reps: i.reps })),
  };
}

export function RoutineForm({
  draft,
  onChange,
}: {
  draft: Draft;
  onChange: (d: Draft) => void;
}) {
  const exercises = useLiveQuery(async () => new Map((await listExercises()).map((e) => [e.id, e]))) ?? new Map<string, Exercise>();
  // Qué renglón está eligiendo ejercicio: su key, 'nuevo' para agregar uno, o null.
  const [picking, setPicking] = useState<string | null>(null);

  const setItem = (key: string, changes: Partial<DraftItem>) =>
    onChange({ ...draft, items: draft.items.map((i) => (i.key === key ? { ...i, ...changes } : i)) });
  const removeItem = (key: string) => onChange({ ...draft, items: draft.items.filter((i) => i.key !== key) });
  const move = (index: number, delta: number) => {
    const items = [...draft.items];
    const [it] = items.splice(index, 1);
    items.splice(index + delta, 0, it);
    onChange({ ...draft, items });
  };

  const pickingItem = draft.items.find((i) => i.key === picking);

  function pick(e: Exercise) {
    if (picking === 'nuevo') {
      onChange({ ...draft, items: [...draft.items, emptyItem(e.id, 4, isTimed(e) ? '30 seg' : '10')] });
    } else if (picking) {
      setItem(picking, { exerciseId: e.id });
    }
    setPicking(null);
  }

  return (
    <div className="stack">
      <label className="field">
        <span className="muted small">Nombre</span>
        <input
          className="search"
          value={draft.name}
          placeholder={groupsLabel(draft.groups) === 'Entrenamiento' ? 'Por ejemplo: Día 1' : groupsLabel(draft.groups)}
          onChange={(e) => onChange({ ...draft, name: e.target.value })}
        />
      </label>

      <div className="stack">
        <span className="muted small">Músculos</span>
        <GroupChips value={draft.groups} onChange={(groups) => onChange({ ...draft, groups })} />
      </div>

      <ol className="routine-items">
        {draft.items.map((item, index) => {
          const exercise = item.exerciseId ? exercises.get(item.exerciseId) : undefined;
          const timed = isTimed(exercise ?? { id: '', name: item.readName ?? '' }, { target: item });
          return (
            <li key={item.key} className={`card routine-item ${exercise ? '' : 'unresolved'}`}>
              <div className="routine-item-head">
                <button className="routine-item-name" onClick={() => setPicking(item.key)}>
                  {exercise ? (
                    <strong className="with-icon">
                      <EquipmentIcon type={equipmentOf(exercise)} />
                      {exercise.name}
                    </strong>
                  ) : (
                    <strong className="accent">Elegir ejercicio: «{item.readName}»</strong>
                  )}
                  {item.raw && <span className="muted small block">Leído: {item.raw}</span>}
                </button>
                <div className="item-tools">
                  <button className="icon-button small" onClick={() => move(index, -1)} disabled={index === 0} aria-label="Subir">
                    ↑
                  </button>
                  <button
                    className="icon-button small"
                    onClick={() => move(index, 1)}
                    disabled={index === draft.items.length - 1}
                    aria-label="Bajar"
                  >
                    ↓
                  </button>
                  <button className="icon-button small" onClick={() => removeItem(item.key)} aria-label="Quitar">
                    ✕
                  </button>
                </div>
              </div>
              <div className="target-row">
                <label>
                  <span className="muted small">Series</span>
                  <input
                    inputMode="numeric"
                    value={item.sets ?? ''}
                    placeholder="–"
                    onChange={(e) => {
                      const n = parseInt(e.target.value.replace(/\D/g, ''), 10);
                      setItem(item.key, { sets: Number.isFinite(n) ? n : null });
                    }}
                  />
                </label>
                <span className="times">×</span>
                <label className="grow">
                  <span className="muted small">{timed ? 'Tiempo' : 'Repeticiones'}</span>
                  <input
                    value={item.reps}
                    placeholder={timed ? '30 seg o 1 min' : '10 o 12-10-8'}
                    onChange={(e) => setItem(item.key, { reps: e.target.value })}
                    onBlur={() => timed && withTimeUnit(item.reps) !== item.reps && setItem(item.key, { reps: withTimeUnit(item.reps) })}
                  />
                </label>
              </div>
            </li>
          );
        })}
      </ol>

      <button className="secondary big" onClick={() => setPicking('nuevo')}>
        + Agregar ejercicio
      </button>

      {picking && (
        <ExercisePicker
          groups={draft.groups}
          exclude={[]}
          initialQuery={pickingItem && !pickingItem.exerciseId ? pickingItem.readName : ''}
          initialGroup={pickingItem?.guessGroup}
          onPick={pick}
          onClose={() => setPicking(null)}
        />
      )}
    </div>
  );
}
