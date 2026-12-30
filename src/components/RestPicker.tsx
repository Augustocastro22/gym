import { useLiveQuery } from 'dexie-react-hooks';
import { getMeta, setMeta } from '../data/db';
import { formatRest } from '../lib/dates';

const OPTIONS = [60, 90, 120, 180];
const DEFAULT_REST = 90;
const STEP = 15;

/** Segundos de descanso elegidos; 0 es sin descanso. Queda guardado para la próxima vez. */
export function useRestSeconds(): number {
  return useLiveQuery(async () => Number((await getMeta('restSeconds')) ?? DEFAULT_REST)) ?? DEFAULT_REST;
}

/** Elegir cuánto se descansa entre series, o nada. */
export function RestPicker() {
  const seconds = useRestSeconds();
  const save = (s: number) => setMeta('restSeconds', String(s));

  return (
    <div className="rest-setting">
      <h3 className="section-title">Descanso entre series</h3>
      <div className="chips">
        <button className={`chip ${seconds === 0 ? 'selected' : ''}`} aria-pressed={seconds === 0} onClick={() => save(0)}>
          Sin descanso
        </button>
        {OPTIONS.map((s) => (
          <button
            key={s}
            className={`chip ${s === seconds ? 'selected' : ''}`}
            aria-pressed={s === seconds}
            onClick={() => save(s)}
          >
            {formatRest(s)}
          </button>
        ))}
      </div>
      {seconds > 0 && (
        <div className="rest-adjust">
          <button className="step-btn small" onClick={() => save(Math.max(STEP, seconds - STEP))} aria-label="Restar 15 segundos al descanso">
            −15
          </button>
          <strong>{formatRest(seconds)}</strong>
          <button className="step-btn small" onClick={() => save(seconds + STEP)} aria-label="Sumar 15 segundos al descanso">
            +15
          </button>
        </div>
      )}
    </div>
  );
}
