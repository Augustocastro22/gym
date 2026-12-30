import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { acceptSuggestion, nameSuggestions, rejectSuggestion, type NameSuggestion } from '../data/db';

/** Ejercicios creados a mano que la app ya conoce con otro nombre. De a uno, y nunca se unen solos. */
export function NameSuggestions() {
  const list = useLiveQuery(nameSuggestions);
  const [busy, setBusy] = useState(false);
  const s = list?.[0];
  if (!s) return null;

  async function answer(action: (s: NameSuggestion) => Promise<void>) {
    setBusy(true);
    try {
      await action(s!);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="create-box">
      <p>
        ¿<strong>{s.exercise.name}</strong> es lo mismo que <strong>{s.existing?.name ?? s.entry.name}</strong>?
      </p>
      <p className="muted small">
        {s.existing
          ? 'Si son el mismo, los uno: todas las series quedan juntas y ves el avance completo.'
          : 'Si es el mismo, le cambio el nombre. Las series que cargaste quedan igual.'}{' '}
        Lo vas a poder buscar con los dos nombres.
      </p>
      <button className="primary" disabled={busy} onClick={() => answer(acceptSuggestion)}>
        {s.existing ? 'Sí, unirlos' : 'Sí, cambiar el nombre'}
      </button>
      <button className="link" disabled={busy} onClick={() => answer(rejectSuggestion)}>
        No, son distintos
      </button>
      {list.length > 1 && <span className="muted small">Quedan {list.length - 1} más para revisar.</span>}
    </section>
  );
}
