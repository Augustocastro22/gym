import { useEffect, useState } from 'react';
import { RoutineForm, toRoutineDraft, type Draft } from '../components/RoutineForm';
import { createRoutine, deleteRoutine, getRoutine, updateRoutine } from '../data/db';
import { newId } from '../lib/ids';
import { back, go } from '../router';

/** Crear (id 'nueva') o editar una rutina. */
export function RoutineEdit({ id }: { id: string }) {
  const isNew = id === 'nueva';
  const [draft, setDraft] = useState<Draft | null>(isNew ? { key: newId(), name: '', groups: [], items: [] } : null);
  const [missing, setMissing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isNew) return;
    getRoutine(id).then((r) => {
      if (!r || r.deleted) return setMissing(true);
      setDraft({
        key: r.id,
        name: r.name,
        groups: r.groups,
        items: r.items.map((i) => ({ key: newId(), exerciseId: i.exerciseId, sets: i.sets, reps: i.reps })),
      });
    });
  }, [id, isNew]);

  if (missing) {
    return (
      <div className="screen">
        <p>No se encontró la rutina.</p>
        <button className="secondary" onClick={() => go('/rutinas')}>
          Ver rutinas
        </button>
      </div>
    );
  }
  if (!draft) return <div className="screen" />;

  const canSave = draft.items.some((i) => i.exerciseId) && !saving;

  async function save() {
    if (!draft) return;
    setSaving(true);
    const data = toRoutineDraft(draft);
    if (isNew) {
      const created = await createRoutine(data);
      return go(`/rutinas/${created.id}`); // ahí se ofrece compartirla
    }
    await updateRoutine(id, data);
    go('/rutinas');
  }

  async function remove() {
    if (!draft || !confirm(`¿Borrar la rutina «${draft.name || 'sin nombre'}»? Los entrenamientos ya cargados no se borran.`)) return;
    await deleteRoutine(id);
    go('/rutinas');
  }

  return (
    <div className="screen">
      <header className="top">
        <button className="icon-button" onClick={() => back('/rutinas')} aria-label="Volver">
          ←
        </button>
        <div className="top-title">
          <h1>{isNew ? 'Nueva rutina' : 'Editar rutina'}</h1>
        </div>
        {!isNew && (
          <button className="link danger" onClick={remove}>
            Borrar
          </button>
        )}
      </header>

      <RoutineForm draft={draft} onChange={setDraft} />

      <button className="primary big" onClick={save} disabled={!canSave}>
        Guardar rutina
      </button>
    </div>
  );
}
