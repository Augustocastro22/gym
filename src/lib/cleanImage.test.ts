import { describe, expect, it } from 'vitest';
import { cleanImage } from './cleanImage';

const W = 600;
const H = 400;

/** Imagen de prueba: `paint` da el brillo de cada punto. */
function image(paint: (x: number, y: number) => number) {
  const lum = new Uint8ClampedArray(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) lum[y * W + x] = paint(x, y);
  return lum;
}
// Un "trazo de letra" de 4 x 14 puntos.
const isLetter = (x: number, y: number) => x >= 100 && x < 104 && y >= 60 && y < 74;
const at = (lum: Uint8ClampedArray, x: number, y: number) => lum[y * W + x];

describe('limpiar la foto', () => {
  it('borra las líneas de la tabla y deja las letras, aunque la celda sea de color', () => {
    const grid = image((x, y) => (isLetter(x, y) ? 20 : x % 150 < 2 || y % 50 < 2 ? 30 : y < 150 ? 190 : 250));
    const { lum, table } = cleanImage(grid, W, H);
    expect(table).toBe(true);
    expect(at(lum, 102, 66)).toBeLessThan(40);
    expect(at(lum, 300, 25)).toBe(255); // línea vertical
    expect(at(lum, 220, 100)).toBe(255); // línea horizontal
    expect(at(lum, 220, 120)).toBe(255); // celda de color
  });

  it('reconoce la tabla con la foto un poco torcida', () => {
    const tilted = image((x, y) => {
      const u = x + y * 0.012;
      const v = y - x * 0.012;
      return ((u % 150) + 150) % 150 < 3 || ((v % 50) + 50) % 50 < 3 ? 30 : 240;
    });
    expect(cleanImage(tilted, W, H).table).toBe(true);
  });

  it('empareja las sombras sin perder las letras', () => {
    const shaded = image((x, y) => (isLetter(x, y) ? 0.3 : 1) * (240 - (x / W) * 150));
    const { lum, table } = cleanImage(shaded, W, H);
    expect(table).toBe(false);
    expect(at(lum, 590, 200)).toBeGreaterThan(230);
    expect(at(lum, 102, 66)).toBeLessThan(110);
  });

  it('da vuelta una captura en modo oscuro', () => {
    const { lum } = cleanImage(image((x, y) => (isLetter(x, y) ? 235 : 20)), W, H);
    expect(at(lum, 102, 66)).toBeLessThan(60);
    expect(at(lum, 300, 200)).toBeGreaterThan(240);
  });
});
