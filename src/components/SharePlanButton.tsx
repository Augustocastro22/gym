import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { listRoutines } from '../data/db';
import { daysLabel, type Plan } from '../data/plans';
import type { Routine } from '../data/types';
import { canShare, copyMessage, routineLink, sendMessage, type ShareMessage, type ShareResult } from '../lib/share';
import { Sheet } from './Sheet';

const COPIED = 'Copiado: pegalo en WhatsApp';

/** Manda la rutina por un enlace, con todos sus días. Antes se puede sacar alguno. `big` ocupa todo el ancho. */
export function SharePlanButton({ plan, big = false }: { plan: Plan; big?: boolean }) {
  const [choosing, setChoosing] = useState(false);
  const [copied, setCopied] = useState(false);
  const what = plan.days.length === 1 ? `«${plan.days[0].name}»` : `la rutina de ${daysLabel(plan.days.length)}`;

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2500);
    return () => window.clearTimeout(t);
  }, [copied]);

  return (
    <>
      <button
        className={big ? 'secondary big with-icon' : 'share-button'}
        onClick={() => setChoosing(true)}
        aria-label={copied ? COPIED : `Compartir ${what}`}
      >
        <svg className="share-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          {copied ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <path d="M12 15V4M8 7.5 12 3.5l4 4M6 11.5H5v9h14v-9h-1" />}
        </svg>
        <span role="status">{copied ? (big ? COPIED : 'Copiado') : big ? `Compartir ${what}` : 'Compartir'}</span>
      </button>
      {choosing && (
        <ShareSheet
          plan={plan}
          onClose={() => setChoosing(false)}
          onCopied={() => {
            setChoosing(false);
            setCopied(true);
          }}
        />
      )}
    </>
  );
}

function ShareSheet({ plan, onClose, onCopied }: { plan: Plan; onClose: () => void; onCopied: () => void }) {
  const [chosen, setChosen] = useState(() => new Set(plan.days.map((d) => d.id)));
  const [error, setError] = useState<string | null>(null);
  const all = useLiveQuery(listRoutines) ?? plan.days;
  const others = all.filter((r) => !plan.days.some((d) => d.id === r.id));
  // En el orden en que se ven, sin importar en cuál se fueron tildando.
  const ids = [...plan.days, ...others].map((r) => r.id).filter((id) => chosen.has(id));

  // Se arma antes de tocar el botón: el iPhone no deja abrir el menú ni copiar si hay que esperar.
  const [message, setMessage] = useState<ShareMessage | null>(null);
  const key = ids.join();
  useEffect(() => {
    let current = true;
    setMessage(null);
    setError(null);
    if (key)
      routineLink(key.split(',')).then(
        (m) => current && setMessage(m),
        (e: Error) => current && setError(e.message),
      );
    return () => {
      current = false;
    };
  }, [key]);

  async function run(action: (m: ShareMessage) => Promise<ShareResult>) {
    if (!message) return;
    const result = await action(message);
    if (result === 'copied') onCopied();
    else if (result === 'shared') onClose();
  }

  const row = (r: Routine) => (
    <li key={r.id}>
      <label className="share-day">
        <input
          type="checkbox"
          checked={chosen.has(r.id)}
          onChange={() => {
            const next = new Set(chosen);
            if (!next.delete(r.id)) next.add(r.id);
            setChosen(next);
          }}
        />
        <span>
          {r.name}
          <span className="muted small block">
            {r.items.length} {r.items.length === 1 ? 'ejercicio' : 'ejercicios'}
          </span>
        </span>
      </label>
    </li>
  );

  return (
    <Sheet title="Compartir rutina" onClose={onClose}>
      {plan.days.length > 1 && <p className="muted">Va todo en un solo enlace. Destildá los días que no quieras mandar.</p>}
      <ul className="share-days">{plan.days.map(row)}</ul>
      {others.length > 0 && (
        <details className="share-others">
          <summary>Sumar otros días</summary>
          <ul className="share-days">{others.map(row)}</ul>
        </details>
      )}
      {error && <p className="message error">{error}</p>}
      {canShare() && (
        <button className="primary big" onClick={() => run(sendMessage)} disabled={!message}>
          {ids.length === 0 ? 'Elegí al menos un día' : !message && !error ? 'Preparando el enlace…' : `Compartir ${daysLabel(ids.length)}`}
        </button>
      )}
      <button className={`${canShare() ? 'secondary' : 'primary'} big`} onClick={() => run(copyMessage)} disabled={!message}>
        Copiar mensaje con el enlace
      </button>
    </Sheet>
  );
}
