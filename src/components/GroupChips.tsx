import { TRAINABLE_GROUPS, type MuscleGroup } from '../data/types';

/** Botones para elegir uno o varios músculos. */
export function GroupChips({ value, onChange }: { value: MuscleGroup[]; onChange: (v: MuscleGroup[]) => void }) {
  const toggle = (g: MuscleGroup) => onChange(value.includes(g) ? value.filter((x) => x !== g) : [...value, g]);
  return (
    <div className="chips big-chips">
      {TRAINABLE_GROUPS.map((g) => (
        <button
          key={g.id}
          className={`chip ${value.includes(g.id) ? 'selected' : ''}`}
          onClick={() => toggle(g.id)}
          aria-pressed={value.includes(g.id)}
        >
          {g.label}
        </button>
      ))}
    </div>
  );
}
