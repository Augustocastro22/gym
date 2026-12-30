import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { trainedDates } from '../data/db';
import { addDays, formatPastDay } from '../lib/dates';
import { Sheet } from './Sheet';

const RECENT_DAYS = 6;

/** Elegir un día que ya pasó, para cargar lo que se hizo o corregirlo. */
export function PastDaySheet({ today, onPick, onClose }: { today: string; onPick: (date: string) => void; onClose: () => void }) {
  const yesterday = addDays(today, -1);
  const [other, setOther] = useState('');
  const trained = useLiveQuery(() => trainedDates(addDays(today, -RECENT_DAYS), yesterday), [today]);
  const days = Array.from({ length: RECENT_DAYS }, (_, i) => addDays(today, -1 - i));
  // El calendario del celular puede dejar escribir una fecha que todavía no pasó.
  const valid = other !== '' && other <= yesterday;

  return (
    <Sheet title="¿Qué día fuiste?" onClose={onClose}>
      <div className="stack">
        {days.map((d) => (
          <button key={d} className="list-item" onClick={() => onPick(d)}>
            <strong>{formatPastDay(d, today)}</strong>
            {trained?.has(d) && <span className="muted small">Ya cargado · ver</span>}
          </button>
        ))}
      </div>
      <label className="field">
        <span className="muted small">Otro día</span>
        <input className="search" type="date" max={yesterday} value={other} onChange={(e) => setOther(e.target.value)} />
      </label>
      {other !== '' && (
        <button className="primary big" disabled={!valid} onClick={() => onPick(other)}>
          {valid ? `Cargar el ${formatPastDay(other, today)}` : 'Elegí un día que ya pasó'}
        </button>
      )}
    </Sheet>
  );
}
