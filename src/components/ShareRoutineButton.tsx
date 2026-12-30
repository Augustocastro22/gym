import { useEffect, useState } from 'react';
import type { Routine } from '../data/types';
import { shareRoutine } from '../lib/share';

/** Manda la rutina por un enlace. `big` ocupa todo el ancho y dice qué rutina es. */
export function ShareRoutineButton({ routine, big = false }: { routine: Routine; big?: boolean }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2500);
    return () => window.clearTimeout(t);
  }, [copied]);

  async function share() {
    try {
      setCopied((await shareRoutine(routine.id)) === 'copied');
    } catch (e) {
      alert((e as Error).message);
    }
  }

  return (
    <button
      className={big ? 'secondary big with-icon' : 'share-button'}
      onClick={share}
      aria-label={copied ? 'Enlace copiado' : `Compartir ${routine.name}`}
    >
      <svg className="share-icon" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        {copied ? (
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        ) : (
          <path d="M12 15V4M8 7.5 12 3.5l4 4M6 11.5H5v9h14v-9h-1" />
        )}
      </svg>
      <span role="status">
        {copied ? (big ? 'Enlace copiado: pegalo en WhatsApp' : 'Copiado') : big ? `Compartir «${routine.name}»` : 'Compartir'}
      </span>
    </button>
  );
}
