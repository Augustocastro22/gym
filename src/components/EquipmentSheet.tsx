import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { applyBar, applyPlate, convertLoad, convertSets, setBar, setEquipment, setLoad, setPlate, setStack, setsForExercise } from '../data/db';
import { choosesLoad, equipmentOf, isRepsOnly, loadFor, unitFor, unitOf, withLoads, type Equipment, type WeightUnit } from '../data/equipment';
import type { Exercise, WorkoutSet } from '../data/types';
import { formatLoad, formatWeight } from '../lib/stats';
import { EquipmentOptions } from './EquipmentOptions';
import { Sheet } from './Sheet';
import { Stepper, parseNumber } from './Stepper';

const isPlates = (s: WorkoutSet) => unitOf(s) === 'ladrillos';
const seriesCount = (n: number) => `${n} ${n === 1 ? 'serie' : 'series'}`;

/** Cambiar con qué se hace el ejercicio y, si hace falta, corregir lo que ya se cargó. */
export function EquipmentSheet({
  exercise,
  onlyLoad = false,
  onClose,
}: {
  exercise: Exercise;
  onlyLoad?: boolean; // solo qué se anota y cuánto pesa la barra o el ladrillo
  onClose: () => void;
}) {
  const unit = unitFor(exercise);
  const plates = unit === 'ladrillos';
  const sets = withLoads(useLiveQuery(() => setsForExercise(exercise.id), [exercise.id]) ?? [], exercise);
  // Una serie sin peso no está ni en kilos ni en ladrillos: no hay nada que corregir.
  const others = isRepsOnly(exercise) ? [] : sets.filter((s) => s.weight > 0 && isPlates(s) !== plates);
  const othersUnit = [...new Set(others.map(unitOf))].join(' y ');

  async function choose(equipment: Equipment) {
    await setEquipment(exercise.id, equipment);
    // Con ladrillos, barra o discos queda abierto: falta decir cuánto pesan y qué se anota.
    if (equipment === 'sinpeso' || (equipment === 'mancuernas' && !sets.some(isPlates))) onClose();
  }

  return (
    <Sheet title={exercise.name} onClose={onClose}>
      {!onlyLoad && (
        <>
          <p className="muted small">¿Con qué lo hacés?</p>
          <EquipmentOptions value={equipmentOf(exercise)} onChange={choose} />
        </>
      )}
      {equipmentOf(exercise) === 'ladrillos' && (
        <section className="stack">
          <h3 className="section-title">¿Qué anotás?</h3>
          <div className="unit-switch measure-switch" role="group" aria-label="Qué se anota">
            <button type="button" className={plates ? 'selected' : ''} aria-pressed={plates} onClick={() => setStack(exercise.id, 'ladrillos')}>
              Ladrillos
            </button>
            <button type="button" className={plates ? '' : 'selected'} aria-pressed={!plates} onClick={() => setStack(exercise.id, 'peso')}>
              Peso
            </button>
          </div>
          <p className="muted small plate-help">
            {plates
              ? 'La cantidad de ladrillos. Si no pesan todos lo mismo, conviene anotar el peso.'
              : 'El peso que marca la máquina donde pusiste la traba, en kg o lb.'}
          </p>
        </section>
      )}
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
      {plates && <PieceWeight key="plate" piece={PLATE} exercise={exercise} sets={sets.filter(isPlates)} onClose={onClose} />}
      {choosesLoad(exercise) && <LoadChoice exercise={exercise} sets={sets.filter((s) => !isPlates(s))} onClose={onClose} />}
    </Sheet>
  );
}

/** Con barra o discos: si se anota un lado o el total y, si es un lado, cuánto pesa la barra. */
function LoadChoice({ exercise, sets, onClose }: { exercise: Exercise; sets: WorkoutSet[]; onClose: () => void }) {
  const load = loadFor(exercise);
  const bar = equipmentOf(exercise) === 'barra';
  const others = sets.filter((s) => s.weight > 0 && s.load !== load).length;
  return (
    <>
      <section className="stack">
        <h3 className="section-title">¿Qué peso anotás?</h3>
        <div className="unit-switch measure-switch" role="group" aria-label="Qué peso se anota">
          {(['lado', 'total'] as const).map((l) => (
            <button key={l} type="button" className={l === load ? 'selected' : ''} aria-pressed={l === load} onClick={() => setLoad(exercise.id, l)}>
              {l === 'lado' ? 'Un lado' : 'Total'}
            </button>
          ))}
        </div>
        <p className="muted small plate-help">
          {load === 'lado'
            ? `Los discos de un solo lado. La app cuenta los dos${bar ? ' y le suma la barra' : ''}.`
            : bar
              ? 'Todo junto, con la barra incluida. Sirve para las barras fijas, que ya traen el peso escrito.'
              : 'Todos los discos juntos.'}
        </p>
      </section>
      {others > 0 && (
        <div className="create-box">
          <p>
            Hay {seriesCount(others)} {load === 'total' ? 'por lado' : 'con el peso total'}. ¿Los números que pusiste eran{' '}
            <strong>{load === 'total' ? 'el total' : 'de un lado'}</strong>?
          </p>
          <button className="primary" onClick={() => convertLoad(exercise.id, load)}>
            Sí, eran {load === 'total' ? 'el total' : 'de un lado'}
          </button>
          <button className="link" onClick={onClose}>
            No, dejalas como están
          </button>
        </div>
      )}
      {load === 'lado' && (
        <PieceWeight
          key={bar ? 'bar' : 'machine'}
          piece={bar ? BAR : MACHINE}
          exercise={exercise}
          sets={sets.filter((s) => s.load === 'lado')}
          onClose={onClose}
        />
      )}
    </>
  );
}

/** Lo que cambia entre un ladrillo, la barra y la máquina vacía. */
interface Piece {
  title: string;
  help: string;
  label: string;
  step: number; // en kg
  common: number[]; // pesos habituales en kg, para elegir con un toque
  name: string; // "peso de la barra"
  question: (load: string) => string; // "¿Eran también con…?"
  remove: string;
  saved: (e: Exercise) => { weight?: number; unit?: WeightUnit };
  inSet: (s: WorkoutSet) => { weight?: number; unit?: WeightUnit };
  save: typeof setPlate;
  apply: typeof applyPlate;
}

const PLATE: Piece = {
  title: 'Peso de cada ladrillo (opcional)',
  help: 'Con este dato la app pasa los ladrillos a kilos. Si cambiás de máquina o de gimnasio, cambialo: lo que ya cargaste queda como estaba.',
  label: 'Cada ladrillo pesa',
  step: 0.5,
  common: [],
  name: 'peso del ladrillo',
  question: (l) => `con ladrillos de ${l}`,
  remove: 'Quitar el peso y contar solo ladrillos',
  saved: (e) => ({ weight: e.plateWeight, unit: e.plateUnit }),
  inSet: (s) => ({ weight: s.plateWeight, unit: s.plateUnit }),
  save: setPlate,
  apply: applyPlate,
};
const BAR: Piece = {
  title: 'Peso de la barra',
  help: 'La olímpica (la larga) suele pesar 20 kg. Si cambiás de barra, cambialo: lo que ya cargaste queda como estaba.',
  label: 'La barra pesa',
  step: 1,
  common: [20, 15, 10],
  name: 'peso de la barra',
  question: (l) => `con una barra de ${l}`,
  remove: 'Quitar el peso y contar solo los discos',
  saved: (e) => ({ weight: e.barWeight, unit: e.barUnit }),
  inSet: (s) => ({ weight: s.barWeight, unit: s.barUnit }),
  save: setBar,
  apply: applyBar,
};
const MACHINE: Piece = {
  ...BAR,
  title: 'Peso de la máquina vacía (opcional)',
  help: 'Si lo sabés, la app lo suma a los discos. Si cambiás de máquina, cambialo: lo que ya cargaste queda como estaba.',
  label: 'Vacía pesa',
  common: [],
  name: 'peso de la máquina',
  question: (l) => `con una máquina de ${l}`,
};

/** Cuánto pesa cada ladrillo, la barra o la máquina. Sin eso se cuentan solo los ladrillos o los discos. */
function PieceWeight({ piece, exercise, sets, onClose }: { piece: Piece; exercise: Exercise; sets: WorkoutSet[]; onClose: () => void }) {
  const { weight: saved, unit: storedUnit } = piece.saved(exercise);
  const savedUnit = storedUnit ?? 'kg';
  const [value, setValue] = useState(saved ? formatWeight(saved) : '');
  const [unit, setUnit] = useState<WeightUnit>(savedUnit);
  const [justSaved, setJustSaved] = useState(false);
  const n = parseNumber(value);
  const valid = n !== null && n > 0;
  const changed = n !== saved || unit !== savedUnit;

  const same = (s: WorkoutSet, weight: number | undefined, u: WeightUnit) =>
    piece.inSet(s).weight === weight && (piece.inSet(s).unit ?? 'kg') === u;
  const missing = saved ? sets.filter((s) => !piece.inSet(s).weight).length : 0;
  const different = saved ? sets.filter((s) => piece.inSet(s).weight && !same(s, saved, savedUnit)).length : 0;

  async function save(weight: number, u: WeightUnit) {
    await piece.save(exercise.id, weight, u);
    if (sets.every((s) => same(s, weight, u))) onClose();
    else setJustSaved(true);
  }

  async function remove() {
    await piece.save(exercise.id, null, unit);
    setValue('');
    setJustSaved(false);
  }

  return (
    <section className="stack">
      <h3 className="section-title">{piece.title}</h3>
      <p className="muted small plate-help">{piece.help}</p>
      {piece.common.length > 0 && (
        <div className="chips">
          {piece.common.map((kg) => {
            const selected = n === kg && unit === 'kg';
            return (
              <button
                key={kg}
                className={`chip ${selected ? 'selected' : ''}`}
                aria-pressed={selected}
                onClick={() => {
                  setValue(String(kg));
                  setUnit('kg');
                  void save(kg, 'kg');
                }}
              >
                {kg} kg
              </button>
            );
          })}
        </div>
      )}
      <Stepper
        label={piece.label}
        value={value}
        onChange={setValue}
        step={unit === 'lb' ? 5 : piece.step}
        unit={unit}
        onUnitChange={setUnit}
        decimal
      />
      {(changed || !justSaved) && (
        <button className="primary" onClick={() => valid && void save(n, unit)} disabled={!valid || !changed}>
          {changed || !saved ? `Guardar ${piece.name}` : 'Guardado'}
        </button>
      )}
      {saved && !changed && missing + different > 0 && (
        <div className="create-box">
          <p>
            {missing > 0 && `Hay ${seriesCount(missing)} sin el ${piece.name}. `}
            {different > 0 && `Hay ${seriesCount(different)} con otro ${piece.name}. `}
            {missing + different === 1 ? '¿Era' : '¿Eran'} también {piece.question(formatLoad(saved, savedUnit))}?
          </p>
          {missing > 0 && (
            <button className="primary" onClick={() => piece.apply(exercise.id)}>
              {different > 0 ? 'Solo las que no tienen peso' : `Sí, de ${formatLoad(saved, savedUnit)}`}
            </button>
          )}
          {different > 0 && (
            <button className="secondary" onClick={() => piece.apply(exercise.id, true)}>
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
          {piece.remove}
        </button>
      )}
    </section>
  );
}
