// Achica una foto en el celular antes de guardarla: las de la cámara pesan varios MB.
// Al volver a dibujarla también se pierden los datos ocultos del archivo, como dónde se sacó.

const MAX_SIDE = 1000;
const MAX_BYTES = 200_000;

/** Tamaño final, sin agrandar ni deformar. */
export function fitSize(width: number, height: number, max = MAX_SIDE): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

async function readImage(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode(); // el navegador ya la endereza según cómo se sostuvo el celular
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function shrinkPhoto(file: Blob): Promise<{ bytes: ArrayBuffer; type: string }> {
  const img = await readImage(file);
  const { width, height } = fitSize(img.naturalWidth, img.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No se pudo preparar la foto');
  ctx.fillStyle = '#fff'; // por si es un PNG transparente
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  let blob: Blob | null = null;
  for (const quality of [0.8, 0.65, 0.5]) {
    blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality));
    if (blob && blob.size <= MAX_BYTES) break;
  }
  if (!blob) throw new Error('No se pudo achicar la foto');
  return { bytes: await blob.arrayBuffer(), type: blob.type };
}
