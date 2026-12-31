/** Si el ejercicio se cuenta en repeticiones o en tiempo. */
export function MeasureSwitch({ timed, onChange }: { timed: boolean; onChange: (timed: boolean) => void }) {
  return (
    <div className="unit-switch measure-switch" role="group" aria-label="Qué se cuenta">
      {[false, true].map((t) => (
        <button key={String(t)} type="button" className={t === timed ? 'selected' : ''} aria-pressed={t === timed} onClick={() => onChange(t)}>
          {t ? 'Tiempo' : 'Repeticiones'}
        </button>
      ))}
    </div>
  );
}
