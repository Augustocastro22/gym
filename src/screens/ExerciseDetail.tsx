import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { LineChart } from '../components/Chart';
import { EquipmentIcon } from '../components/EquipmentIcon';
import { EquipmentSheet } from '../components/EquipmentSheet';
import { ExerciseImageSheet, ImageIcon, hasImage } from '../components/ExerciseImage';
import { ExercisePicker } from '../components/ExercisePicker';
import { getExercise, mergeExercises, renameExercise, setsForExercise } from '../data/db';
import { otherNames } from '../data/defaults';
import { EQUIPMENT, equipmentOf, unitFor } from '../data/equipment';
import { groupLabel, type Exercise } from '../data/types';
import { formatShort } from '../lib/dates';
import { formatLoad, formatWeight, groupByDate, kgEquivalent, summarizeSets, volumeByDay } from '../lib/stats';
import { back } from '../router';

export function ExerciseDetail({ id }: { id: string }) {
  const exercise = useLiveQuery(() => getExercise(id).then((e) => e ?? null), [id]);
  const sets = useLiveQuery(() => setsForExercise(id), [id]);
  const [changing, setChanging] = useState(false);
  const [showImage, setShowImage] = useState(false);
  const [merging, setMerging] = useState(false);

  if (exercise === null) return <div className="screen"><p>No se encontró el ejercicio.</p></div>;
  if (!exercise || !sets) return <div className="screen" />;

  const days = groupByDate(sets);
  const equipment = equipmentOf(exercise);
  const { unit, points, left } = volumeByDay(sets, unitFor(exercise));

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
          {EQUIPMENT.find((e) => e.id === equipment)!.label}
          {equipment === 'ladrillos' && exercise.plateWeight && ` de ${formatLoad(exercise.plateWeight, exercise.plateUnit ?? 'kg')}`}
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

      <section className="card">
        <h2 className="section-title">Volumen por día</h2>
        <p className="muted small">Suma de {unit === 'kg' ? 'kilos' : 'ladrillos'} × repeticiones de todas las series.</p>
        <LineChart points={points} unit={unit} />
        {left > 0 && (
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
                {kgEquivalent(d.sets) && <span className="muted small"> ({kgEquivalent(d.sets)})</span>}
              </span>
              <span className="muted small">
                {d.sets.length} {d.sets.length === 1 ? 'serie' : 'series'}
                {d.unit === 'repeticiones'
                  ? ` · ${d.volume} ${d.volume === 1 ? 'repetición' : 'repeticiones'}`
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
