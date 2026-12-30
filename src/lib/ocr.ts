// Lee el texto de una o varias fotos en el mismo celular (Tesseract). Las fotos se suben a ningún lado:
// solo se descargan, la primera vez, el lector y el idioma español (unos MB, quedan guardados).

import { cardLine, findCards, looksLikeCards } from './cardPhoto';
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

/** El texto de cada foto, en el mismo orden. */
export async function readImages(files: Blob[], onProgress?: OcrProgress): Promise<string[]> {
  onProgress?.(0, 'Preparando el lector…');
  const { createWorker, PSM } = await import('tesseract.js');
  let page = 0;
  const worker = await createWorker('spa', 1, {
    logger: (m: { status: string; progress: number }) => {
      if (m.status !== 'recognizing text' || files.length === 1) onProgress?.(m.progress, STATUS[m.status] ?? 'Leyendo…');
      else onProgress?.((page + m.progress) / files.length, `Leyendo la foto ${page + 1} de ${files.length}…`);
    },
  });

  const setMode = (mode: (typeof PSM)[keyof typeof PSM]) => worker.setParameters({ tessedit_pageseg_mode: mode });
  let cardsBefore = false; // la foto anterior era de tarjetas: lo más probable es que esta también

  /** Captura de una app con tarjetas: un renglón por ejercicio. Vacío si no lo es. */
  async function readCards(canvas: HTMLCanvasElement): Promise<string> {
    await setMode(PSM.SINGLE_BLOCK);
    const { blocks } = (await worker.recognize(canvas, {}, { text: true, blocks: true })).data;
    const words = (blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)));
    const cards = findCards(
      words.map(({ text, confidence, bbox }) => ({
        text,
        confidence,
        left: bbox.x0,
        right: bbox.x1,
        top: bbox.y0,
        bottom: bbox.y1,
      })),
      canvas.width,
    );
    const lines: string[] = [];
    for (const card of cards) lines.push(cardLine(card, (await worker.recognize(canvas, { rectangle: card.box })).data.text));
    cardsBefore = lines.some(Boolean);
    return lines.filter(Boolean).join('\n');
  }

  async function readPage(file: Blob): Promise<string> {
    const { canvas, table } = await prepare(file);
    const read = async (mode: (typeof PSM)[keyof typeof PSM]) => {
      await setMode(mode);
      return (await worker.recognize(canvas)).data.text;
    };
    // Por su cuenta el lector separa una tabla en columnas (todos los nombres, después todas las series):
    // ahí se le pide que lea cada renglón de punta a punta.
    if (table && !cardsBefore) {
      const text = await read(PSM.SINGLE_BLOCK);
      return (looksLikeCards(text) && (await readCards(canvas))) || text;
    }
    const cards = cardsBefore && (await readCards(canvas));
    if (cards) return cards;
    const text = await read(PSM.AUTO);
    if (looksLikeCards(text)) return (await readCards(canvas)) || text;
    return isSplitTable(text) ? await read(PSM.SINGLE_BLOCK) : text;
  }

  try {
    const texts: string[] = [];
    for (; page < files.length; page++) texts.push(await readPage(files[page]));
    return texts;
  } finally {
    await worker.terminate();
  }
}
