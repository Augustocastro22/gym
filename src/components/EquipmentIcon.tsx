import { EQUIPMENT, type Equipment } from '../data/equipment';

/** Dibujo de con qué se hace el ejercicio. */
export function EquipmentIcon({ type, size = 28 }: { type: Equipment; size?: number }) {
  return (
    <svg
      className="equipment-icon"
      viewBox="0 0 32 24"
      width={size}
      height={size * 0.75}
      role="img"
      aria-label={EQUIPMENT.find((e) => e.id === type)?.label}
    >
      {type === 'mancuernas' && (
        <>
          <rect x="4" y="7.5" width="3" height="9" rx="1" />
          <rect x="7.6" y="5" width="4" height="14" rx="1.2" />
          <rect x="11" y="10.6" width="10" height="2.8" />
          <rect x="20.4" y="5" width="4" height="14" rx="1.2" />
          <rect x="25" y="7.5" width="3" height="9" rx="1" />
        </>
      )}
      {type === 'barra' && (
        <>
          <rect x="0.5" y="11.1" width="31" height="1.8" rx="0.9" />
          <rect x="3.4" y="6" width="1.9" height="12" rx="0.8" />
          <rect x="5.9" y="3" width="2.4" height="18" rx="0.9" />
          <rect x="23.7" y="3" width="2.4" height="18" rx="0.9" />
          <rect x="26.7" y="6" width="1.9" height="12" rx="0.8" />
        </>
      )}
      {type === 'ladrillos' && (
        <>
          <rect x="15.2" y="0" width="1.6" height="4" />
          {[0, 1, 2, 3, 4].map((i) => (
            <rect key={i} x="7" y={2.6 + i * 4.3} width="18" height="3.4" rx="0.8" opacity={i < 3 ? 1 : 0.4} />
          ))}
          <rect x="24" y="12.1" width="5.5" height="1.6" rx="0.8" />
        </>
      )}
      {type === 'sinpeso' && (
        <>
          <circle cx="16" cy="3.8" r="2.8" />
          <path
            d="M7.5 4.5 16 10l8.5-5.5M16 10v5.5M10.5 22.5l5.5-7 5.5 7"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {type === 'discos' && (
        <path
          fillRule="evenodd"
          d="M16 1.5a10.5 10.5 0 1 0 0 21 10.5 10.5 0 0 0 0-21Zm0 3.2a7.3 7.3 0 1 1 0 14.6 7.3 7.3 0 0 1 0-14.6Zm0 1.5a5.8 5.8 0 1 0 0 11.6 5.8 5.8 0 0 0 0-11.6Zm0 3.8a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z"
        />
      )}
    </svg>
  );
}
