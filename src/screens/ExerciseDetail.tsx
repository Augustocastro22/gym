import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { LineChart } from '../components/Chart';
import { EquipmentIcon } from '../components/EquipmentIcon';
import { EquipmentSheet } from '../components/EquipmentSheet';
import { ExerciseImageSheet, ImageIcon, hasImage } from '../components/ExerciseImage';
import { ExercisePicker } from '../components/ExercisePicker';
import { MeasureSwitch } from '../components/MeasureSwitch';
import { convertTimed, getExercise, mergeExercises, renameExercise, setMeasure, setsForExercise } from '../data/db';
import { otherNames } from '../data/defaults';
import { EQUIPMENT, choosesLoad, equipmentOf, loadFor, unitFor, withLoads } from '../data/equipment';
import { groupLabel, type Exercise } from '../data/types';
import { formatShort } from '../lib/dates';
import { clock, isTimed } from '../lib/duration';
import { formatLoad, formatWeight, groupByDate, kgEquivalent, summarizeSets, timeByDay, volumeByDay } from '../lib/stats';
import { back } from '../router';

export function ExerciseDetail({ id }: { id: string }) {
  const exercise = useLiveQuery(() => getExercise(id).then((e) => e ?? null), [id]);
  const rawSets = useLiveQuery(() => setsForExercise(id), [id]);
  const [changing, setChanging] = useState(false);
  const [showImage, setShowImage] = useState(false);
  const [merging, setMerging] = useState(false);

  if (exercise === null) return <div className="screen"><p>No se encontró el ejercicio.</p></div>;
  if (!exercise || !rawSets) return <div className="screen" />;

  const sets = withLoads(rawSets, exercise);
  const load = loadFor(exercise);
  const noBar = equipmentOf(exercise) === 'barra' && sets.some((s) => s.load === 'lado' && !s.barWeight);

  const days = groupByDate(sets);
  const equipment = equipmentOf(exercise);
  const timed = isTimed(exercise, { last: days[0]?.sets });
  const { unit, points, left } = volumeByDay(sets.filter((s) => !s.timed), unitFor(exercise));
  const others = sets.filter((s) => !!s.timed !== timed).length; // las que se contaron de la otra manera

  async function rename() {
    const name = prompt('Nuevo nombre del ejercicio', exercise!.name);
    if (name) await renameExercise(exercise!.id, name);
  }

  async function merge(other: Exercise) {
    const question = `¿Son el mismo ejercicio? Las series de «${other.name}» pasan a «${exercise!.name}» y queda uno solo. No se puede deshacer.`;
    if (!confirm(question)) return;
    await mergeExercises(other.id, exercise!.id);
    setMerging(false);
  }
  const alsoKnownAs = otherNames(exercise);

  return (
    <div className="screen">
      <header className="top">
        <button className="icon-button" onClick={() => back('/ejercicios')} aria-label="Volver">
          ←
        </button>
        <div className="top-title">
          <h1>{exercise.name}</h1>
          <span className="muted small">{groupLabel(exercise.group)}</span>
        </div>
        <button className="link" onClick={rename}>
          Renombrar
        </button>
      </header>

      <button className="list-item" onClick={() => setChanging(true)}>
        <span className="with-icon">
          <EquipmentIcon type={equipment} />
          <span>
            {EQUIPMENT.find((e) => e.id === equipment)!.label}
            {unitFor(exercise) === 'ladrillos' && exercise.plateWeight && ` de ${formatLoad(exercise.plateWeight, exercise.plateUnit ?? 'kg')}`}
            {load === 'lado' && equipment === 'barra' && exercise.barWeight && ` de ${formatLoad(exercise.barWeight, exercise.barUnit ?? 'kg')}`}
            {equipment === 'ladrillos' && unitFor(exercise) !== 'ladrillos' && <span className="muted small block">Se anota el peso</span>}
            {choosesLoad(exercise) && <span className="muted small block">Se anota {load === 'lado' ? 'un lado' : 'el total'}</span>}
          </span>
        </span>
        <span className="link small">Cambiar</span>
      </button>

      <button className="list-item" onClick={() => setShowImage(true)}>
        <span className="with-icon">
          <ImageIcon size={28} />
          Imagen
        </span>
        <span className="link small">{hasImage(exercise) ? 'Ver' : 'Agregar'}</span>
      </button>

      <div className="measure-row">
        <span>Se cuenta</span>
        <MeasureSwitch timed={timed} onChange={(t) => void setMeasure(exercise.id, t ? 'tiempo' : 'reps')} />
      </div>

      <section className="card">
        <h2 className="section-title">{timed ? 'Tiempo' : 'Volumen'} por día</h2>
        <p className="muted small">
          {timed ? 'Suma del tiempo' : `Suma de ${unit === 'kg' ? 'kilos' : 'ladrillos'} × repeticiones`} de todas las series.
        </p>
        {!timed && noBar && (
          <button className="link small" onClick={() => setChanging(true)}>
            Hay series sin contar la barra. ¿Cuánto pesa?
          </button>
        )}
        <LineChart points={timed ? timeByDay(sets) : points} unit={timed ? 'segundos' : unit} />
        {others > 0 && (
          <div className="create-box">
            <p>
              Hay {others} {others === 1 ? 'serie anotada' : 'series anotadas'} {timed ? 'en repeticiones' : 'por tiempo'}. ¿Los números que
              pusiste eran <strong>{timed ? 'segundos' : 'repeticiones'}</strong>? Si no, dejalas así: no entran en el gráfico.
            </p>
            <button className="secondary" onClick={() => void convertTimed(exercise.id, timed)}>
              Sí, eran {timed ? 'segundos' : 'repeticiones'}
            </button>
          </div>
        )}
        {!timed && left > 0 && (
          <button className="link small" onClick={() => setChanging(true)}>
            Hay series en {unit === 'kg' ? 'ladrillos' : 'kg'} que no entran en el gráfico. ¿Corregirlas?
          </button>
        )}
      </section>

      <section>
        <h2 className="section-title">Historial</h2>
        {days.length === 0 && <p className="muted">Todavía no hay series de este ejercicio.</p>}
        <ul className="list">
          {days.map((d) => (
            <li key={d.date} className="history-item">
              <span className="muted small">{formatShort(d.date)}</span>
              <span>
                {summarizeSets(d.sets)}
                {kgEquivalent(d.sets) && <span className="muted small"> ({kgEquivalent(d.sets)}{d.sets.some((s) => s.load === 'lado') && ' en total'})</span>}
              </span>
              <span className="muted small">
                {d.sets.length} {d.sets.length === 1 ? 'serie' : 'series'}
                {d.unit === 'repeticiones'
                  ? ` · ${d.volume} ${d.volume === 1 ? 'repetición' : 'repeticiones'}`
                  : d.unit === 'segundos'
                  ? ` · total ${clock(d.volume)}`
                  : d.unit && ` · volumen ${formatWeight(Math.round(d.volume))}${d.unit === 'kg' ? ' kg' : ''}`}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section>
        {alsoKnownAs.length > 0 && <p className="muted small">También se llama: {alsoKnownAs.join(', ')}.</p>}
        <button className="link small" onClick={() => setMerging(true)}>
          ¿Lo tenés repetido con otro nombre? Unirlos
        </button>
      </section>

      {showImage && <ExerciseImageSheet exercise={exercise} onClose={() => setShowImage(false)} />}
      {merging && (
        <ExercisePicker
          title={`¿Cuál es el mismo que «${exercise.name}»?`}
          canCreate={false}
          groups={[exercise.group]}
          exclude={[exercise.id]}
          onPick={merge}
          onClose={() => setMerging(false)}
        />
      )}
      {changing && <EquipmentSheet exercise={exercise} onClose={() => setChanging(false)} />}
    </div>
  );
}
