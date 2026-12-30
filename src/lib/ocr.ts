// Lee el texto de una foto en el mismo celular (Tesseract). La foto no se sube a ningún lado:
// solo se descargan, la primera vez, el lector y el idioma español (unos MB, quedan guardados).

import { cleanImage } from './cleanImage';
import { isSplitTable } from './routineText';

export type OcrProgress = (fraction: number, label: string) => void;

const STATUS: Record<string, string> = {
  'loading tesseract core': 'Preparando el lector…',
  'initializing tesseract': 'Preparando el lector…',
  'loading language traineddata': 'Descargando español (solo la primera vez)…',
  'initializing api': 'Preparando el lector…',
  'recognizing text': 'Leyendo la foto…',
};

const MAX_SIDE = 2400;
const MAX_ZOOM = 3;

/** Lleva la foto a un tamaño cómodo de leer (una captura chica se agranda) y la limpia. */
async function prepare(file: Blob): Promise<{ canvas: HTMLCanvasElement; table: boolean }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(MAX_ZOOM, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  // Fondo blanco: una captura puede tener partes transparentes.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = img.data;
  const gray = new Uint8ClampedArray(d.length / 4);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) gray[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  const { lum, table } = cleanImage(gray, canvas.width, canvas.height);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) d[i] = d[i + 1] = d[i + 2] = lum[j];
  ctx.putImageData(img, 0, 0);
  return { canvas, table };
}

export async function readImageText(file: Blob, onProgress?: OcrProgress): Promise<string> {
  onProgress?.(0, 'Preparando el lector…');
  const [{ createWorker, PSM }, { canvas, table }] = await Promise.all([import('tesseract.js'), prepare(file)]);
  const worker = await createWorker('spa', 1, {
    logger: (m: { status: string; progress: number }) => onProgress?.(m.progress, STATUS[m.status] ?? 'Leyendo…'),
  });
  const read = async (mode: (typeof PSM)[keyof typeof PSM]) => {
    await worker.setParameters({ tessedit_pageseg_mode: mode });
    return (await worker.recognize(canvas)).data.text;
  };
  try {
    // Por su cuenta el lector separa una tabla en columnas (todos los nombres, después todas las series):
    // ahí se le pide que lea cada renglón de punta a punta.
    if (table) return await read(PSM.SINGLE_BLOCK);
    const text = await read(PSM.AUTO);
    return isSplitTable(text) ? await read(PSM.SINGLE_BLOCK) : text;
  } finally {
    await worker.terminate();
  }
}
