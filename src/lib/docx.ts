// Lee el texto de un documento de Word (.docx) en el mismo celular: es un zip con un XML adentro.
// Una tabla sale con un renglón por fila, igual que cuando se lee de una foto.

export class DocumentError extends Error {}

const BROKEN = 'No se pudo leer el documento. Probá con otro, o copiá el texto y pegalo.';
const MAX_XML = 8_000_000; // ya descomprimido: un archivo chico puede inflarse muchísimo

export async function readDocument(file: File): Promise<string> {
  if (/\.txt$/i.test(file.name)) return file.text();
  if (!/\.docx$/i.test(file.name)) {
    throw new DocumentError(
      /\.pdf$/i.test(file.name)
        ? 'Todavía no se pueden leer PDF. Sacale una captura a cada hoja y cargalas como fotos.'
        : 'Solo se pueden leer documentos de Word (.docx) o de texto (.txt).',
    );
  }
  let xml: string | null;
  try {
    xml = await unzip(new Uint8Array(await file.arrayBuffer()), 'word/document.xml');
  } catch (e) {
    console.error(e);
    xml = null;
  }
  if (xml === null) throw new DocumentError(BROKEN);
  return documentText(xml);
}

/** Saca un archivo del zip, buscándolo en el índice que va al final. */
async function unzip(bytes: Uint8Array<ArrayBuffer>, name: string): Promise<string | null> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) return null;
  let at = view.getUint32(end + 16, true);
  for (let n = view.getUint16(end + 10, true); n > 0; n--) {
    if (view.getUint32(at, true) !== 0x02014b50) return null;
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const entry = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength)).replace(/\\/g, '/');
    if (entry === name) {
      const local = view.getUint32(at + 42, true);
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const data = bytes.slice(start, start + size);
      if (method === 0) return new TextDecoder().decode(data);
      return method === 8 ? inflate(data) : null;
    }
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return null;
}

async function inflate(data: Uint8Array<ArrayBuffer>): Promise<string> {
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const decoder = new TextDecoder();
  let text = '';
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.length;
    if (size > MAX_XML) {
      await reader.cancel();
      throw new Error('Demasiado grande');
    }
    text += decoder.decode(value, { stream: true });
  }
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescape = (s: string) =>
  s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w+));/gi, (all, hex?: string, dec?: string, name?: string) => {
    if (name) return ENTITIES[name] ?? all;
    const code = hex ? parseInt(hex, 16) : Number(dec);
    return code <= 0x10ffff ? String.fromCodePoint(code) : '';
  });

export function documentText(xml: string): string {
  // Un cuadro de texto viene dos veces: como es ahora y para versiones viejas de Word.
  const source = xml.replace(/<mc:Fallback>[^]*?<\/mc:Fallback>/g, '');
  const out: string[] = [];
  let paragraph = '';
  let cell: string[] | null = null; // párrafos de la celda en la que se está
  let row: string[][] = [];
  for (const m of source.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:(tab|br|cr|tr|tc)(?:\s[^>]*)?\/?>|<\/w:(p|tc|tr)>/g)) {
    const [, text, open, close] = m;
    if (text !== undefined) paragraph += unescape(text);
    else if (open === 'tr') row = [];
    else if (open === 'tc') cell = [];
    else if (open === 'tab') paragraph += ' ';
    else if (open || close === 'p') {
      (cell ?? out).push(paragraph.trim());
      paragraph = '';
    } else if (close === 'tc') {
      row.push((cell ?? []).filter(Boolean));
      cell = null;
    } else {
      // Dos ejercicios que comparten la fila: uno por renglón, cada uno con sus números.
      const height = Math.max(0, ...row.map((c) => c.length));
      for (let i = 0; i < height; i++) out.push(row.map((c) => c[i] ?? '').filter(Boolean).join(' '));
      row = [];
    }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
