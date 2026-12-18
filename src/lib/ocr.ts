// Lee el texto de una foto en el mismo celular (Tesseract). La foto no se sube a ningún lado:
// solo se descargan, la primera vez, el lector y el idioma español (unos MB, quedan guardados).

export type OcrProgress = (fraction: number, label: string) => void;

const STATUS: Record<string, string> = {
  'loading tesseract core': 'Preparando el lector…',
  'initializing tesseract': 'Preparando el lector…',
  'loading language traineddata': 'Descargando español (solo la primera vez)…',
  'initializing api': 'Preparando el lector…',
  'recognizing text': 'Leyendo la foto…',
};

/** Achica la foto, la pasa a gris y le sube el contraste: así se lee mejor y más rápido. */
async function prepare(file: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  const max = 2000;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  let min = 255;
  let maxL = 0;
  const lum = new Uint8ClampedArray(d.length / 4);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    lum[j] = l;
    if (l < min) min = l;
    if (l > maxL) maxL = l;
  }
  const range = Math.max(1, maxL - min);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const v = ((lum[j] - min) / range) * 255;
    d[i] = d[i + 1] = d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export async function readImageText(file: Blob, onProgress?: OcrProgress): Promise<string> {
  onProgress?.(0, 'Preparando el lector…');
  const [{ createWorker }, image] = await Promise.all([import('tesseract.js'), prepare(file)]);
  const worker = await createWorker('spa', 1, {
    logger: (m: { status: string; progress: number }) => onProgress?.(m.progress, STATUS[m.status] ?? 'Leyendo…'),
  });
  try {
    const { data } = await worker.recognize(image);
    return data.text;
  } finally {
    await worker.terminate();
  }
}
