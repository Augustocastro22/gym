import { formatDayMonth } from '../lib/dates';
import { clock } from '../lib/duration';

export interface Point {
  date: string;
  value: number;
}

const W = 320;
const H = 170;
const PAD = { left: 44, right: 14, top: 14, bottom: 26 };

/** Gráfico de línea simple, de la fecha más vieja a la más nueva. */
export function LineChart({ points, unit }: { points: Point[]; unit: string }) {
  if (points.length < 2) {
    return <p className="muted small chart-empty">Con dos entrenamientos de este ejercicio ya se ve la línea.</p>;
  }

  const values = points.map((p) => p.value);
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    min = min * 0.9;
    max = max * 1.1 || 1;
  } else {
    const pad = (max - min) * 0.15;
    min = Math.max(0, min - pad);
    max = max + pad;
  }

  const x = (i: number) => PAD.left + (i / (points.length - 1)) * (W - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + (1 - (v - min) / (max - min)) * (H - PAD.top - PAD.bottom);
  const path = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
  const fmt = (v: number) => (unit === 'segundos' ? clock(v) : v >= 10000 ? `${Math.round(v / 1000)}k` : String(Math.round(v)));
  const lastP = points[points.length - 1];

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Gráfico de ${unit} por día`}>
      {[max, (max + min) / 2, min].map((v) => (
        <g key={v}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} className="grid" />
          <text x={PAD.left - 6} y={y(v) + 4} textAnchor="end" className="axis">
            {fmt(v)}
          </text>
        </g>
      ))}
      <path d={path} className="line" />
      {points.map((p, i) => (
        <circle key={p.date} cx={x(i)} cy={y(p.value)} r={points.length > 30 ? 2 : 3.5} className="dot" />
      ))}
      <text x={PAD.left} y={H - 6} className="axis">
        {formatDayMonth(points[0].date)}
      </text>
      <text x={W - PAD.right} y={H - 6} textAnchor="end" className="axis">
        {formatDayMonth(lastP.date)}
      </text>
    </svg>
  );
}
