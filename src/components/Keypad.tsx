import { useEffect, useRef } from 'react';
import type { WeightUnit } from '../data/equipment';
import { formatWeight } from '../lib/stats';
import { bumpValue } from './Stepper';

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * Teclado propio para el peso y las repeticiones: no tapa la tabla ni mueve la pantalla como el del celular.
 * La primera tecla reemplaza el número que había. Usar con `key` para que arranque de nuevo en cada casillero.
 */
export function Keypad({
  session,
  title,
  hint,
  value,
  onChange,
  step,
  bumpBy = bumpValue,
  decimal,
  unit,
  onUnitChange,
  action,
  onAction,
  onClose,
}: {
  session: unknown; // cambia cada vez que se toca un casillero, aunque sea el mismo
  title: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  step: number;
  bumpBy?: (value: string, delta: number) => string; // si no alcanza con sumar el paso
  decimal: boolean;
  unit?: WeightUnit;
  onUnitChange?: (u: WeightUnit) => void;
  action: string;
  onAction: () => void;
  onClose: () => void;
}) {
  const fresh = useRef(true);
  useEffect(() => {
    fresh.current = true;
  }, [session]);

  function press(key: string) {
    const current = fresh.current ? '' : value;
    fresh.current = false;
    if (key === ',' && (!decimal || current.includes(','))) return;
    const next = key === ',' && current === '' ? '0,' : current + key;
    if (/^\d{0,4}(,\d{0,2})?$/.test(next)) onChange(next.replace(/^0+(?=\d)/, ''));
  }
  function erase() {
    onChange(fresh.current ? '' : value.slice(0, -1));
    fresh.current = false;
  }
  function bump(delta: number) {
    fresh.current = true;
    onChange(bumpBy(value, delta));
  }

  // Teclado de la compu, para cuando se usa desde ahí.
  const onKey = useRef<(e: KeyboardEvent) => void>(() => {});
  onKey.current = (e) => {
    if (/^\d$/.test(e.key)) press(e.key);
    else if (e.key === ',' || e.key === '.') press(',');
    else if (e.key === 'Backspace') erase();
    else if (e.key === 'Enter') onAction();
    else if (e.key === 'Escape') onClose();
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey.current(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  return (
    <div className="keypad" role="group" aria-label={title}>
      <div className="keypad-head">
        <span>
          {title}
          {hint && <span className="muted"> · {hint}</span>}
        </span>
        <button className="keypad-close" onClick={onClose} aria-label="Cerrar el teclado">
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
      </div>
      <div className="keypad-keys">
        {DIGITS.map((d) => (
          <button key={d} onClick={() => press(d)}>
            {d}
          </button>
        ))}
        {decimal ? <button onClick={() => press(',')}>,</button> : <span />}
        <button onClick={() => press('0')}>0</button>
        <button onClick={erase} aria-label="Borrar un número">
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
            <path d="M8.5 6H20v12H8.5L3.5 12zM11 9.5l5 5M16 9.5l-5 5" />
          </svg>
        </button>
      </div>
      <div className="keypad-side">
        <button onClick={() => bump(step)} aria-label={`Sumar ${formatWeight(step)}`}>
          +{formatWeight(step)}
        </button>
        <button onClick={() => bump(-step)} aria-label={`Restar ${formatWeight(step)}`}>
          −{formatWeight(step)}
        </button>
        {unit && onUnitChange && (
          <button onClick={() => onUnitChange(unit === 'kg' ? 'lb' : 'kg')} aria-label={`Está en ${unit}. Cambiar a ${unit === 'kg' ? 'lb' : 'kg'}`}>
            <span className={unit === 'kg' ? '' : 'off'}>kg</span>
            <span className={unit === 'lb' ? '' : 'off'}>lb</span>
          </button>
        )}
        <button className="go" onClick={onAction}>
          {action}
        </button>
      </div>
    </div>
  );
}
