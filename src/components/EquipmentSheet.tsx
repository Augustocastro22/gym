import { useLiveQuery } from 'dexie-react-hooks';
import { convertSets, setEquipment, setsForExercise } from '../data/db';
import { equipmentOf, unitFor, unitOf, type Equipment } from '../data/equipment';
import type { Exercise } from '../data/types';
import { EquipmentOptions } from './EquipmentOptions';
import { Sheet } from './Sheet';

/** Cambiar con qué se hace el ejercicio y, si hace falta, corregir lo que ya se cargó. */
export function EquipmentSheet({ exercise, onClose }: { exercise: Exercise; onClose: () => void }) {
  const current = equipmentOf(exercise);
  const unit = unitFor(current);
  const otherUnit = unit === 'kg' ? 'ladrillos' : 'kg';
  const others = useLiveQuery(
    async () => (await setsForExercise(exercise.id)).filter((s) => unitOf(s) !== unit).length,
    [exercise.id, unit],
  );

  async function choose(equipment: Equipment) {
    await setEquipment(exercise.id, equipment);
    const sets = await setsForExercise(exercise.id);
    if (sets.every((s) => unitOf(s) === unitFor(equipment))) onClose();
  }

  return (
    <Sheet title={exercise.name} onClose={onClose}>
      <p className="muted small">¿Con qué lo hacés?</p>
      <EquipmentOptions value={current} onChange={choose} />
      {!!others && (
        <div className="create-box">
          <p>
            Ya hay {others} {others === 1 ? 'serie cargada' : 'series cargadas'} en {otherUnit}. ¿Los números que pusiste
            eran <strong>{unit}</strong>?
          </p>
          <button className="primary" onClick={() => convertSets(exercise.id, unit).then(onClose)}>
            Sí, eran {unit}
          </button>
          <button className="link" onClick={onClose}>
            No, dejalas en {otherUnit}
          </button>
        </div>
      )}
    </Sheet>
  );
}
