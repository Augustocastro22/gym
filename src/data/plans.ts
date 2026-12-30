// Una rutina completa es un conjunto de días ("Día 1: pecho", "Día 2: piernas"). Cada día es un registro
// de la tabla routines, y los que van juntos llevan el mismo planId.

import type { Routine } from './types';

export interface Plan {
  key: string;
  days: Routine[]; // en orden, siempre al menos uno
}

// Hasta el 30/12/2026 los días cargados juntos no quedaban unidos. Se reconocen porque se guardaron
// uno atrás del otro; a mano, entre uno y otro pasan minutos.
const TOGETHER_MS = 5_000;

/** Junta los días de cada rutina. No cambia el orden de la lista: manda el primer día de cada una. */
export function groupPlans(routines: Routine[]): Plan[] {
  const keys = new Map<string, string>();
  const loose = routines.filter((r) => !r.planId && !r.sharedKey).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  loose.forEach((r, i) => {
    const prev = loose[i - 1];
    const together = prev && Date.parse(r.createdAt) - Date.parse(prev.createdAt) <= TOGETHER_MS;
    keys.set(r.id, together ? keys.get(prev.id)! : r.id);
  });
  const plans = new Map<string, Plan>();
  for (const r of routines) {
    const key = r.planId ?? keys.get(r.id) ?? r.id;
    const plan = plans.get(key);
    if (plan) plan.days.push(r);
    else plans.set(key, { key, days: [r] });
  }
  return [...plans.values()];
}

export const daysLabel = (n: number) => (n === 1 ? '1 día' : `${n} días`);
