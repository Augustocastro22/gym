/** Valor con botones grandes de − y +. El número también se puede escribir. */
export function Stepper({
  label,
  value,
  onChange,
  step,
  unit,
  decimal = false,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  step: number;
  unit?: string;
  decimal?: boolean;
}) {
  const num = parseNumber(value) ?? 0;
  const bump = (delta: number) => {
    const next = Math.max(0, Math.round((num + delta) * 100) / 100);
    onChange(decimal ? String(next).replace('.', ',') : String(Math.round(next)));
  };

  return (
    <div className="stepper">
      <span className="stepper-label">{label}</span>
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

export function parseNumber(s: string): number | null {
  const n = Number(s.replace(',', '.'));
  return s.trim() !== '' && Number.isFinite(n) ? n : null;
}
