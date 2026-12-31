import { useEffect, useRef, useState } from 'react';
import { beep } from '../lib/alerts';
import { clock } from '../lib/duration';

const R = 46;
const AROUND = 2 * Math.PI * R;

/**
 * Cuenta regresiva de una serie por tiempo, a pantalla completa para verla con el celular en el piso.
 * Al llegar a cero avisa y guarda el tiempo entero; si se corta antes, guarda lo que se hizo.
 * Se calcula con la hora de inicio, así sigue bien aunque el celular frene la app un rato.
 */
export function SetTimer({
  title,
  subtitle,
  seconds,
  onDone,
  onWrite,
  onCancel,
}: {
  title: string;
  subtitle: string;
  seconds: number;
  onDone: (seconds: number) => void;
  onWrite: () => void; // poner el tiempo a mano
  onCancel: () => void;
}) {
  const [start] = useState(() => Date.now());
  const [now, setNow] = useState(start);
  const saved = useRef(false);
  const remaining = Math.max(0, seconds * 1000 - (now - start));
  const elapsed = Math.min(seconds, Math.floor((now - start) / 1000));

  function finish(done: number) {
    if (saved.current) return;
    saved.current = true;
    onDone(done);
  }

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 100);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.clearInterval(timer);
      document.body.style.overflow = overflow;
    };
  }, []);

  useEffect(() => {
    if (remaining > 0 || saved.current) return;
    beep();
    finish(seconds);
  }, [remaining === 0]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="set-timer" role="dialog" aria-modal="true" aria-label={`Temporizador de ${title}`}>
      <div className="set-timer-title">
        <h2>{title}</h2>
        <span className="muted">{subtitle}</span>
      </div>
      <div className="set-timer-dial" role="timer">
        <svg viewBox="0 0 100 100" aria-hidden="true">
          <circle cx="50" cy="50" r={R} />
          <circle
            cx="50"
            cy="50"
            r={R}
            className="left"
            strokeDasharray={AROUND}
            strokeDashoffset={AROUND * (1 - remaining / (seconds * 1000))}
          />
        </svg>
        <strong>{clock(Math.ceil(remaining / 1000))}</strong>
      </div>
      <div className="set-timer-actions">
        <button className="primary big" onClick={() => finish(elapsed)} disabled={elapsed < 1}>
          Cortar y guardar {clock(elapsed)}
        </button>
        <div className="row-between">
          <button className="link" onClick={onWrite}>
            Escribir el tiempo
          </button>
          <button className="link" onClick={onCancel}>
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}
