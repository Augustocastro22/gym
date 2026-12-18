import { setWeekGoal } from '../data/db';
import { Sheet } from './Sheet';

const OPTIONS = [1, 2, 3, 4, 5, 6, 7];

export function WeekGoalSheet({
  weekStart,
  current,
  onClose,
}: {
  weekStart: string;
  current?: number;
  onClose: () => void;
}) {
  async function choose(days: number) {
    await setWeekGoal(weekStart, days);
    onClose();
  }

  return (
    <Sheet title="¿Cuántos días vas a ir esta semana?" onClose={onClose}>
      <div className="goal-grid">
        {OPTIONS.map((n) => (
          <button key={n} className={`goal-option ${n === current ? 'selected' : ''}`} onClick={() => choose(n)}>
            {n}
          </button>
        ))}
      </div>
      <p className="muted small">La podés cambiar durante la semana.</p>
    </Sheet>
  );
}
