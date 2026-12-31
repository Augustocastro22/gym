import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { createExercise, listExercises, normalizeName, setPhoto } from '../data/db';
import { otherNames } from '../data/defaults';
import { MOBILITY, equipmentOf, guessEquipment, type Equipment } from '../data/equipment';
import { MUSCLE_GROUPS, groupLabel, type Exercise, type MuscleGroup } from '../data/types';
import { guessTimed } from '../lib/duration';
import { matchExercise } from '../lib/matchExercise';
import { isSimilar } from '../lib/similar';
import { EquipmentIcon } from './EquipmentIcon';
import { EquipmentOptions } from './EquipmentOptions';
import { ExerciseImageButton, PhotoField, hasImage, type NewPhoto } from './ExerciseImage';
import { MeasureSwitch } from './MeasureSwitch';
import { Sheet } from './Sheet';

/**
 * Elegir un ejercicio que ya existe o crear uno nuevo.
 * Muestra los ejercicios de los músculos del día; al buscar, aparecen también los demás.
 */
export function ExercisePicker({
  groups,
  exclude,
  onPick,
  onClose,
  initialQuery = '',
  initialGroup,
  title = 'Agregar ejercicio',
  canCreate = true,
  note,
  similarTo,
}: {
  title?: string;
  note?: string;
  similarTo?: Exercise; // los parecidos a este van primero
  canCreate?: boolean;
  initialQuery?: string;
  initialGroup?: MuscleGroup;
  groups: MuscleGroup[];
  exclude: string[];
  onPick: (e: Exercise) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [chosenGroup, setNewGroup] = useState<MuscleGroup | null>(null); // null: el que se sugiere
  const [newEquipment, setNewEquipment] = useState<Equipment | null>(null); // null: lo que diga el nombre
  const [newTimed, setNewTimed] = useState<boolean | null>(null); // null: lo que diga el nombre
  const [newPhoto, setNewPhoto] = useState<NewPhoto | null>(null);
  const [creating, setCreating] = useState(false);
  const all = useLiveQuery(listExercises);

  const q = normalizeName(query);
  const searching = q.length > 0;
  const newGroup = chosenGroup ?? (MOBILITY.test(q) ? 'movilidad' : (initialGroup ?? groups[0] ?? 'otro'));
  /** Otro nombre por el que se lo encontró, si no fue por el principal. */
  const foundAs = (e: Exercise) =>
    searching && !normalizeName(e.name).includes(q) ? otherNames(e).find((n) => normalizeName(n).includes(q)) : undefined;
  const available = (all ?? []).filter(
    (e) => !exclude.includes(e.id) && (normalizeName(e.name).includes(q) || foundAs(e) !== undefined),
  );
  // Nada con esas letras: puede ser el mismo con otro nombre o mal escrito. Se pregunta antes de crear otro.
  const similar = q.length > 2 && available.length === 0 ? matchExercise(query, all ?? []) : null;
  const exact = (all ?? []).find((e) => normalizeName(e.name) === q);

  // Sin músculos elegidos, o buscando, se muestran todos los grupos.
  const shownGroups = MUSCLE_GROUPS.filter((g) => groups.length === 0 || groups.includes(g.id));
  const similarOnes = similarTo && !searching ? available.filter((e) => isSimilar(similarTo, e)) : [];
  const others = searching && groups.length > 0 ? available.filter((e) => !groups.includes(e.group)) : [];

  async function create() {
    const e = await createExercise(query, newGroup, newEquipment ?? undefined, newTimed === null ? undefined : newTimed ? 'tiempo' : 'reps');
    if (newPhoto) await setPhoto(e.id, newPhoto);
    onPick(e);
  }

  const item = (e: Exercise, showGroup: boolean) => (
    <li key={e.id} className="picker-row">
      <button className="list-item" onClick={() => onPick(e)}>
        <span className="with-icon">
          <EquipmentIcon type={equipmentOf(e)} />
          <span>
            {e.name}
            {foundAs(e) && <span className="muted small block">También: {foundAs(e)}</span>}
          </span>
        </span>
        {showGroup && <span className="muted small">{groupLabel(e.group)}</span>}
      </button>
      {hasImage(e) && <ExerciseImageButton exercise={e} />}
    </li>
  );

  return (
    <Sheet title={title} onClose={onClose}>
      {note && <p className="muted small">{note}</p>}
      <input
        className="search"
        placeholder={canCreate ? 'Buscar o escribir uno nuevo' : 'Buscar'}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setCreating(false);
        }}
        enterKeyHint="search"
      />

      {exact && exclude.includes(exact.id) && <p className="muted small">«{exact.name}» ya está en este entrenamiento.</p>}

      {similar && !exact && exclude.includes(similar.id) && (
        <p className="muted small">«{similar.name}» puede ser el mismo, y ya está en este entrenamiento.</p>
      )}
      {similar && !exact && !exclude.includes(similar.id) && (
        <section>
          <h3 className="section-title">¿Es este?</h3>
          <ul className="list">{item(similar, true)}</ul>
        </section>
      )}

      <div className="picker-list">
        {similarOnes.length > 0 && (
          <section>
            <h3 className="section-title">Parecidos</h3>
            <ul className="list">{similarOnes.map((e) => item(e, false))}</ul>
          </section>
        )}
        {shownGroups.map((g) => {
          const list = available.filter((e) => e.group === g.id && !similarOnes.includes(e));
          if (list.length === 0) return null;
          return (
            <section key={g.id}>
              <h3 className="section-title">{similarOnes.length > 0 ? `Otros de ${g.label.toLocaleLowerCase('es')}` : g.label}</h3>
              <ul className="list">{list.map((e) => item(e, false))}</ul>
            </section>
          );
        })}
        {others.length > 0 && (
          <section>
            <h3 className="section-title">Otros músculos</h3>
            <ul className="list">{others.map((e) => item(e, true))}</ul>
          </section>
        )}
        {groups.length > 0 && !searching && (
          <p className="muted small">Para un ejercicio de otro músculo, buscalo por nombre.</p>
        )}
      </div>

      {canCreate && searching && !exact && (
        <div className="create-box">
          {(available.length > 0 || similar) && !creating ? (
            <button className="link" onClick={() => setCreating(true)}>
              + Crear «{query.trim()}» como ejercicio nuevo
            </button>
          ) : (
            <>
              <p className="small">
                Crear <strong>«{query.trim()}»</strong> en:
              </p>
              <div className="chips">
                {MUSCLE_GROUPS.map((g) => (
                  <button
                    key={g.id}
                    className={`chip ${g.id === newGroup ? 'selected' : ''}`}
                    onClick={() => setNewGroup(g.id)}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
              <p className="small">¿Con qué se hace?</p>
              <EquipmentOptions value={newEquipment ?? guessEquipment(query)} onChange={setNewEquipment} />
              <p className="small">¿Qué se cuenta?</p>
              <MeasureSwitch timed={newTimed ?? guessTimed(query)} onChange={setNewTimed} />
              <PhotoField value={newPhoto} onChange={setNewPhoto} />
              <button className="primary" onClick={create}>
                Crear y agregar
              </button>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}
