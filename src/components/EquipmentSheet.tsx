import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { applyPlate, convertSets, setEquipment, setPlate, setsForExercise } from '../data/db';
import { equipmentOf, isRepsOnly, unitFor, unitOf, type Equipment, type WeightUnit } from '../data/equipment';
import type { Exercise, WorkoutSet } from '../data/types';
import { formatLoad, formatWeight } from '../lib/stats';
import { EquipmentOptions } from './EquipmentOptions';
import { Sheet } from './Sheet';
import { Stepper, parseNumber } from './Stepper';

const isPlates = (s: WorkoutSet) => unitOf(s) === 'ladrillos';
const seriesCount = (n: number) => `${n} ${n === 1 ? 'serie' : 'series'}`;

/** Cambiar con qué se hace el ejercicio y, si hace falta, corregir lo que ya se cargó. */
export function EquipmentSheet({ exercise, onClose }: { exercise: Exercise; onClose: () => void }) {
  const unit = unitFor(exercise);
  const plates = unit === 'ladrillos';
  const sets = useLiveQuery(() => setsForExercise(exercise.id), [exercise.id]) ?? [];
  // Una serie sin peso no está ni en kilos ni en ladrillos: no hay nada que corregir.
  const others = isRepsOnly(exercise) ? [] : sets.filter((s) => s.weight > 0 && isPlates(s) !== plates);
  const othersUnit = [...new Set(others.map(unitOf))].join(' y ');

  async function choose(equipment: Equipment) {
    await setEquipment(exercise.id, equipment);
    // Con ladrillos queda abierto, por si se quiere poner cuánto pesa cada uno.
    if (equipment === 'sinpeso' || (equipment !== 'ladrillos' && !sets.some(isPlates))) onClose();
  }

  return (
    <Sheet title={exercise.name} onClose={onClose}>
      <p className="muted small">¿Con qué lo hacés?</p>
      <EquipmentOptions value={equipmentOf(exercise)} onChange={choose} />
      {others.length > 0 && (
        <div className="create-box">
          <p>
            Ya hay {seriesCount(others.length)} en {othersUnit}. ¿Los números que pusiste eran <strong>{unit}</strong>?
          </p>
          <button className="primary" onClick={() => convertSets(exercise.id, unit).then(onClose)}>
            Sí, eran {unit}
          </button>
          <button className="link" onClick={onClose}>
            No, dejalas en {othersUnit}
          </button>
        </div>
      )}
      {plates && <PlateWeight exercise={exercise} sets={sets.filter(isPlates)} onClose={onClose} />}
    </Sheet>
  );
}

/** Cuánto pesa cada ladrillo de esa máquina. Es opcional: sin eso se cuentan ladrillos. */
function PlateWeight({ exercise, sets, onClose }: { exercise: Exercise; sets: WorkoutSet[]; onClose: () => void }) {
  const saved = exercise.plateWeight;
  const savedUnit = exercise.plateUnit ?? 'kg';
  const [value, setValue] = useState(saved ? formatWeight(saved) : '');
  const [unit, setUnit] = useState<WeightUnit>(savedUnit);
  const [justSaved, setJustSaved] = useState(false);
  const n = parseNumber(value);
  const valid = n !== null && n > 0;
  const changed = n !== saved || unit !== savedUnit;

  const missing = saved ? sets.filter((s) => !s.plateWeight).length : 0;
  const different = saved
    ? sets.filter((s) => s.plateWeight && (s.plateWeight !== saved || (s.plateUnit ?? 'kg') !== savedUnit)).length
    : 0;

  async function save() {
    if (!valid) return;
    await setPlate(exercise.id, n, unit);
    if (sets.every((s) => s.plateWeight === n && (s.plateUnit ?? 'kg') === unit)) onClose();
    else setJustSaved(true);
  }

  async function remove() {
    await setPlate(exercise.id, null, unit);
    setValue('');
    setJustSaved(false);
  }

  return (
    <section className="stack">
      <h3 className="section-title">Peso de cada ladrillo (opcional)</h3>
      <p className="muted small plate-help">
        Con este dato la app pasa los ladrillos a kilos. Si cambiás de máquina o de gimnasio, cambialo: lo que ya cargaste
        queda como estaba.
      </p>
      <Stepper
        label="Cada ladrillo pesa"
        value={value}
        onChange={setValue}
        step={unit === 'lb' ? 5 : 0.5}
        unit={unit}
        onUnitChange={setUnit}
        decimal
      />
      {(changed || !justSaved) && (
        <button className="primary" onClick={save} disabled={!valid || !changed}>
          {changed || !saved ? 'Guardar peso del ladrillo' : 'Guardado'}
        </button>
      )}
      {saved && !changed && missing + different > 0 && (
        <div className="create-box">
          <p>
            {missing > 0 && `Hay ${seriesCount(missing)} sin peso de ladrillo. `}
            {different > 0 && `Hay ${seriesCount(different)} con otro peso de ladrillo. `}
            {missing + different === 1 ? '¿Era' : '¿Eran'} también con ladrillos de <strong>{formatLoad(saved, savedUnit)}</strong>?
          </p>
          {missing > 0 && (
            <button className="primary" onClick={() => applyPlate(exercise.id)}>
              {different > 0 ? 'Solo las que no tienen peso' : `Sí, de ${formatLoad(saved, savedUnit)}`}
            </button>
          )}
          {different > 0 && (
            <button className="secondary" onClick={() => applyPlate(exercise.id, true)}>
              {missing > 0 ? 'Todas' : `Sí, de ${formatLoad(saved, savedUnit)}`}
            </button>
          )}
          <button className="link" onClick={onClose}>
            No, dejalas como están
          </button>
        </div>
      )}
      {saved && (
        <button className="link small" onClick={remove}>
          Quitar el peso y contar solo ladrillos
        </button>
      )}
    </section>
  );
}
