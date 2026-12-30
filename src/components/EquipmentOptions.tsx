import { EQUIPMENT, type Equipment } from '../data/equipment';
import { EquipmentIcon } from './EquipmentIcon';

export function EquipmentOptions({ value, onChange }: { value: Equipment; onChange: (e: Equipment) => void }) {
  return (
    <div className="equipment-options">
      {EQUIPMENT.map((e) => (
        <button
          key={e.id}
          type="button"
          className={`equipment-option ${e.id === value ? 'selected' : ''}`}
          aria-pressed={e.id === value}
          onClick={() => onChange(e.id)}
        >
          <EquipmentIcon type={e.id} size={44} />
          <strong>{e.label}</strong>
          <span className="muted small">{e.hint}</span>
        </button>
      ))}
    </div>
  );
}
