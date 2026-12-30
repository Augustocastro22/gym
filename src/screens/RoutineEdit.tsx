import { useEffect, useState } from 'react';
import { RoutineForm, toRoutineDraft, type Draft } from '../components/RoutineForm';
import { createRoutine, deleteRoutine, getRoutine, listRoutines, planIdOf, updateRoutine } from '../data/db';
import { groupPlans } from '../data/plans';
import { newId } from '../lib/ids';
import { back, go } from '../router';

/** Crear (id 'nueva') o editar un día de una rutina. `joinId`: un día de la rutina a la que se suma el nuevo. */
export function RoutineEdit({ id, joinId }: { id: string; joinId?: string }) {
  const isNew = id === 'nueva';
  const [draft, setDraft] = useState<Draft | null>(isNew ? { key: newId(), name: '', groups: [], items: [] } : null);
  const [missing, setMissing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [partOf, setPartOf] = useState(!!joinId); // es uno de los días de una rutina de varios

  useEffect(() => {
    if (isNew) return;
    void listRoutines().then((list) =>
      setPartOf(groupPlans(list).some((p) => p.days.length > 1 && p.days.some((d) => d.id === id))),
    );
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
      const created = await createRoutine(data, { planId: joinId && (await planIdOf(joinId)) });
      return go(`/rutinas/${created.id}`); // ahí se ofrece compartirla
    }
    await updateRoutine(id, data);
    go('/rutinas');
  }

  async function remove() {
    const what = `${partOf ? 'de la rutina el día' : 'la rutina'} «${draft?.name || 'sin nombre'}»`;
    if (!draft || !confirm(`¿Borrar ${what}? Los entrenamientos ya cargados no se borran.`)) return;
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
          <h1>{partOf ? (isNew ? 'Nuevo día' : 'Editar día') : isNew ? 'Nueva rutina' : 'Editar rutina'}</h1>
        </div>
        {!isNew && (
          <button className="link danger" onClick={remove}>
            Borrar
          </button>
        )}
      </header>

      <RoutineForm draft={draft} onChange={setDraft} />

      <button className="primary big" onClick={save} disabled={!canSave}>
        {partOf ? 'Guardar día' : 'Guardar rutina'}
      </button>
    </div>
  );
}
