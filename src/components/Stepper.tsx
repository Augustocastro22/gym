import type { WeightUnit } from '../data/equipment';
import { formatWeight } from '../lib/stats';

const WEIGHT_UNITS: WeightUnit[] = ['kg', 'lb'];

/** Valor con botones grandes de − y +. El número también se puede escribir. */
export function Stepper({
  label,
  value,
  onChange,
  step,
  unit,
  onUnitChange,
  decimal = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  step: number;
  unit?: string;
  /** Si está, se puede elegir entre kg y lb. */
  onUnitChange?: (u: WeightUnit) => void;
  decimal?: boolean;
}) {
  const num = parseNumber(value) ?? 0;
  const bump = (delta: number) => {
    const next = Math.max(0, Math.round((num + delta) * 100) / 100);
    onChange(decimal ? String(next).replace('.', ',') : String(Math.round(next)));
  };

  return (
    <div className="stepper">
      <div className="row-between">
        <span className="stepper-label">{label}</span>
        {onUnitChange && (
          <div className="unit-switch" role="group" aria-label={`Unidad de ${label}`}>
            {WEIGHT_UNITS.map((u) => (
              <button
                key={u}
                type="button"
                className={u === unit ? 'selected' : ''}
                aria-pressed={u === unit}
                onClick={() => onUnitChange(u)}
              >
                {u}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="stepper-row">
        <button type="button" className="step-btn" onClick={() => bump(-step)} aria-label={`Restar ${step} a ${label}`}>
          −
        </button>
        <label className="stepper-value">
          <input
            inputMode={decimal ? 'decimal' : 'numeric'}
            value={value}
            onChange={(e) => onChange(e.target.value.replace(/[^0-9.,]/g, ''))}
            onFocus={(e) => e.target.select()}
            aria-label={label}
          />
          {unit && <span className="unit">{unit}</span>}
        </label>
        <button type="button" className="step-btn" onClick={() => bump(step)} aria-label={`Sumar ${step} a ${label}`}>
          +
        </button>
      </div>
    </div>
  );
}

/** Suma o resta un paso a lo escrito, sin bajar de `min`. */
export function bumpValue(value: string, delta: number, min = 0): string {
  return formatWeight(Math.max(min, (parseNumber(value) ?? 0) + delta));
}

export function parseNumber(s: string): number | null {
  const n = Number(s.replace(',', '.'));
  return s.trim() !== '' && Number.isFinite(n) ? n : null;
}
