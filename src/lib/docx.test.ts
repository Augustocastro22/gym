// @ts-expect-error la app no usa los tipos de Node; esto corre solo en las pruebas
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { DocumentError, documentText, readDocument } from './docx';
import { parseRoutineText } from './routineText';

const p = (...runs: string[]) => `<w:p w:rsidR="1"><w:pPr><w:pStyle w:val="a"/></w:pPr>${runs.map((r) => `<w:r><w:t xml:space="preserve">${r}</w:t></w:r>`).join('')}</w:p>`;
const cell = (...lines: string[]) => `<w:tc><w:tcPr/>${lines.map((l) => p(l)).join('')}</w:tc>`;
const row = (...cells: string[]) => `<w:tr>${cells.join('')}</w:tr>`;
const doc = (body: string) => `<?xml version="1.0"?><w:document><w:body>${body}</w:body></w:document>`;

/** Un .docx mínimo: zip con dos archivos. */
function docx(xml: string, compress = true): File {
  const enc = new TextEncoder();
  const files = [['[Content_Types].xml', '<Types/>'], ['word/document.xml', xml]].map(([name, text]) => {
    const raw = enc.encode(text);
    return { name: enc.encode(name), raw, data: compress ? new Uint8Array(deflateRawSync(raw)) : raw };
  });
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const index: Uint8Array<ArrayBuffer>[] = [];
  let at = 0;
  const bytes = (size: number, fields: [number, number, 2 | 4][]) => {
    const v = new DataView(new ArrayBuffer(size));
    for (const [pos, value, n] of fields) n === 2 ? v.setUint16(pos, value, true) : v.setUint32(pos, value, true);
    return new Uint8Array(v.buffer);
  };
  for (const f of files) {
    const method = compress ? 8 : 0;
    const local = bytes(30, [[0, 0x04034b50, 4], [8, method, 2], [18, f.data.length, 4], [22, f.raw.length, 4], [26, f.name.length, 2]]);
    index.push(bytes(46, [[0, 0x02014b50, 4], [10, method, 2], [20, f.data.length, 4], [24, f.raw.length, 4], [28, f.name.length, 2], [42, at, 4]]), f.name);
    parts.push(local, f.name, new Uint8Array(f.data));
    at += 30 + f.name.length + f.data.length;
  }
  const size = index.reduce((n, b) => n + b.length, 0);
  const end = bytes(22, [[0, 0x06054b50, 4], [8, 2, 2], [10, 2, 2], [12, size, 4], [16, at, 4]]);
  return new File([...parts, ...index, end], 'rutina.docx');
}

describe('documentos de Word', () => {
  it('lee renglones, aunque el texto venga partido, con acentos y símbolos', async () => {
    const xml = doc(p('Día 1: pecho &amp; tríceps') + p('Press ', 'banca', ' 4x10') + p() + p('Fondos 3x&#49;2'));
    for (const compress of [true, false]) {
      expect(await readDocument(docx(xml, compress))).toBe('Día 1: pecho & tríceps\nPress banca 4x10\n\nFondos 3x12');
    }
  });

  it('una tabla sale renglón por renglón, también con dos ejercicios en la misma fila', () => {
    const text = documentText(
      doc(
        '<w:tbl>' +
          row(cell('DIA 1 PECHO-BICEPS')) +
          row(cell('Ejercicio'), cell('Series'), cell('Repeticiones'), cell('Descanso')) +
          row(cell('Banco plano con barra'), cell('4'), cell('12-12-10-10'), cell('1’ 20”')) +
          row(cell('Abd bisagra', 'Twist'), cell('4'), cell('20', '30'), cell('1’')) +
          '</w:tbl>',
      ),
    );
    expect(parseRoutineText(text)).toMatchObject([
      {
        name: 'DIA 1 PECHO-BICEPS',
        items: [
          { name: 'Banco plano con barra', sets: 4, reps: '12-12-10-10' },
          { name: 'Abd bisagra', sets: 4, reps: '20' },
          { name: 'Twist', sets: 4, reps: '30' },
        ],
      },
    ]);
  });

  it('avisa con palabras claras si no lo puede leer', async () => {
    await expect(readDocument(new File(['x'], 'rutina.pdf'))).rejects.toThrow('PDF');
    await expect(readDocument(new File(['x'], 'rutina.doc'))).rejects.toThrow('.docx');
    await expect(readDocument(new File(['no es un zip'], 'rutina.docx'))).rejects.toThrow(DocumentError);
    expect(await readDocument(new File(['Prensa 4x12'], 'rutina.txt'))).toBe('Prensa 4x12');
  });
});
