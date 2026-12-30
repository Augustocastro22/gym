import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { LineChart } from '../components/Chart';
import { EquipmentIcon } from '../components/EquipmentIcon';
import { EquipmentSheet } from '../components/EquipmentSheet';
import { getExercise, renameExercise, setsForExercise } from '../data/db';
import { EQUIPMENT, equipmentOf, unitFor, unitOf } from '../data/equipment';
import { groupLabel } from '../data/types';
import { formatShort } from '../lib/dates';
import { formatWeight, groupByDate, summarizeSets } from '../lib/stats';
import { back } from '../router';

export function ExerciseDetail({ id }: { id: string }) {
  const exercise = useLiveQuery(() => getExercise(id).then((e) => e ?? null), [id]);
  const sets = useLiveQuery(() => setsForExercise(id), [id]);
  const [changing, setChanging] = useState(false);

  if (exercise === null) return <div className="screen"><p>No se encontró el ejercicio.</p></div>;
  if (!exercise || !sets) return <div className="screen" />;

  const days = groupByDate(sets);
  const equipment = equipmentOf(exercise);
  const unit = unitFor(equipment);
  // Kilos y ladrillos no se pueden comparar: el gráfico usa solo la unidad del ejercicio.
  const sameUnit = sets.filter((s) => unitOf(s) === unit);
  const points = [...groupByDate(sameUnit)].reverse().map((d) => ({ date: d.date, value: d.volume }));

  async function rename() {
    const name = prompt('Nuevo nombre del ejercicio', exercise!.name);
    if (name) await renameExercise(exercise!.id, name);
  }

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
        </span>
        <span className="link small">Cambiar</span>
      </button>

      <section className="card">
        <h2 className="section-title">Volumen por día</h2>
        <p className="muted small">Suma de {unit === 'kg' ? 'peso' : 'ladrillos'} × repeticiones de todas las series.</p>
        <LineChart points={points} unit={unit} />
        {sameUnit.length < sets.length && (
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
              <span>{summarizeSets(d.sets)}</span>
              <span className="muted small">
                {d.sets.length} {d.sets.length === 1 ? 'serie' : 'series'}
                {d.unit && ` · volumen ${formatWeight(Math.round(d.volume))}${d.unit === 'kg' ? ' kg' : ''}`}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {changing && <EquipmentSheet exercise={exercise} onClose={() => setChanging(false)} />}
    </div>
  );
}
