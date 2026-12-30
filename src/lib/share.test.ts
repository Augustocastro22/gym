import { describe, expect, it } from 'vitest';
import { shareMessage } from './share';

const day = (name: string, n: number) => ({
  name,
  items: Array.from({ length: n }, () => ({ name: 'Remo', group: 'espalda' as const, sets: 4, reps: '10' })),
});
const url = 'https://ejemplo.test/#/compartida/cabc';

describe('mensaje para compartir', () => {
  it('cuenta qué días trae y termina con el enlace', () => {
    expect(shareMessage([day('Pecho y tríceps', 6), day('Piernas', 1)], url).text).toBe(
      `Te paso mi rutina de 2 días:\n• Pecho y tríceps (6 ejercicios)\n• Piernas (1 ejercicio)\n\nTocá el enlace para verla y guardarla en la app:\n${url}`,
    );
  });

  it('con un solo día usa su nombre', () => {
    const m = shareMessage([day('Piernas', 5)], url);
    expect(m.title).toBe('Piernas');
    expect(m.text).toMatch(/^Te paso mi rutina «Piernas» \(5 ejercicios\)\./);
  });
});
