import { useEffect, useRef, useState } from 'react';
import { beep } from '../lib/alerts';

const fmt = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * Cuenta regresiva del descanso, fija abajo de la pantalla.
 * Se calcula con la hora de fin, así sigue bien aunque el celular frene la app un rato.
 */
export function RestTimer({ end, onChange }: { end: number; onChange: (end: number | null) => void }) {
  const [now, setNow] = useState(Date.now());
  const alerted = useRef(false);
  const remaining = end - now;

  useEffect(() => {
    alerted.current = false;
  }, [end]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (remaining <= 0 && !alerted.current) {
      alerted.current = true;
      beep();
      // Después de avisar, el cartel queda unos segundos y se va solo.
      const hide = window.setTimeout(() => onChange(null), 8000);
      return () => window.clearTimeout(hide);
    }
  }, [remaining <= 0]); // eslint-disable-line react-hooks/exhaustive-deps

  if (remaining <= 0) {
    return (
      <div className="rest-timer done" role="status">
        <strong>¡Descanso terminado! A la próxima serie</strong>
        <button className="icon-button" onClick={() => onChange(null)} aria-label="Cerrar aviso">
          ✕
        </button>
      </div>
    );
  }

  return (
    <div className="rest-timer" role="timer" aria-label="Descanso">
      <button className="step-btn small" onClick={() => onChange(end - 15_000)} aria-label="Restar 15 segundos">
        −15
      </button>
      <div className="rest-time">
        <span className="muted small">Descanso</span>
        <strong>{fmt(remaining)}</strong>
      </div>
      <button className="step-btn small" onClick={() => onChange(end + 15_000)} aria-label="Sumar 15 segundos">
        +15
      </button>
      <button className="link" onClick={() => onChange(null)}>
        Saltar
      </button>
    </div>
  );
}

export const REST_OPTIONS = [60, 90, 120, 180];
