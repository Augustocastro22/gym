// Prepara una foto para leerla: empareja el fondo (sombras, celdas de color) y, si es una tabla,
// borra las líneas, que si no se confunden con letras. Trabaja sobre el brillo de cada punto (0 a 255).

export interface CleanImage {
  lum: Uint8ClampedArray;
  /** Es una tabla con líneas: hay que leerla renglón por renglón y no columna por columna. */
  table: boolean;
}

const BLOCK = 16;
const DARK = 170;

export function cleanImage(source: Uint8ClampedArray, width: number, height: number): CleanImage {
  const lum = Uint8ClampedArray.from(source);
  // Letras claras sobre fondo oscuro (capturas en modo oscuro): se da vuelta.
  if (median(lum) < 110) for (let i = 0; i < lum.length; i++) lum[i] = 255 - lum[i];
  flatten(lum, width, height);
  const table = eraseLines(lum, width, height);
  // Las celdas de color quedan blancas. Solo en tablas: aclararía demasiado una letra a lápiz.
  if (table) for (let i = 0; i < lum.length; i++) lum[i] = ((lum[i] / 255 - 0.25) / (0.74 - 0.25)) * 255;
  return { lum, table };
}

function median(lum: Uint8ClampedArray): number {
  const count = new Uint32Array(256);
  for (const v of lum) count[v]++;
  let seen = 0;
  for (let v = 0; v < 256; v++) {
    seen += count[v];
    if (seen * 2 >= lum.length) return v;
  }
  return 255;
}

/** Divide cada punto por el brillo del papel a su alrededor, así el fondo queda parejo. */
function flatten(lum: Uint8ClampedArray, width: number, height: number): void {
  const bw = Math.ceil(width / BLOCK);
  const bh = Math.ceil(height / BLOCK);
  const brightest = new Uint8Array(bw * bh);
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / BLOCK) * bw;
    for (let x = 0; x < width; x++) {
      const b = row + Math.floor(x / BLOCK);
      const v = lum[y * width + x];
      if (v > brightest[b]) brightest[b] = v;
    }
  }
  const paper = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      let v = 0;
      for (let ny = Math.max(0, y - 1); ny <= Math.min(bh - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(bw - 1, x + 1); nx++) v = Math.max(v, brightest[ny * bw + nx]);
      }
      paper[y * bw + x] = v;
    }
  }
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / BLOCK) * bw;
    for (let x = 0; x < width; x++) {
      const p = paper[row + Math.floor(x / BLOCK)];
      const i = y * width + x;
      lum[i] = p < 60 ? 255 : (lum[i] / p) * 255; // todo negro (bordes de la foto): no hay nada escrito
    }
  }
}

/** Borra los trazos rectos mucho más largos que una letra. Devuelve si forman una tabla. */
function eraseLines(lum: Uint8ClampedArray, width: number, height: number): boolean {
  const min = Math.round(Math.max(width, height) * 0.035);
  const erase = new Uint8Array(lum.length);
  const scan = (outer: number, inner: number, at: (o: number, i: number) => number) => {
    let lines = 0;
    // Si la foto está un poco torcida, cada línea cruza varias filas: se juntan los pedazos seguidos.
    let covered = new Uint8Array(inner);
    let open = false;
    for (let o = 0; o <= outer; o++) {
      let found = false;
      let start = 0;
      for (let i = 0; o < outer && i <= inner; i++) {
        if (i < inner && lum[at(o, i)] < DARK) continue;
        if (i - start >= min) {
          for (let k = start; k < i; k++) erase[at(o, k)] = covered[k] = 1;
          found = true;
        }
        start = i + 1;
      }
      if (open && !found) {
        if (covered.reduce((n, c) => n + c, 0) > inner * 0.25) lines++;
        covered = new Uint8Array(inner);
      }
      open = found;
    }
    return lines;
  };
  const across = scan(height, width, (y, x) => y * width + x);
  const down = scan(width, height, (x, y) => y * width + x);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!erase[y * width + x]) continue;
      // Un punto más alrededor, por el borde difuso de la línea.
      for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) lum[ny * width + nx] = 255;
      }
    }
  }
  return across >= 3 && down >= 2;
}
