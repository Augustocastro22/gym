// Arma los dibujos de public/ejercicios a partir de una copia de Workout Guide (CC BY-SA 4.0).
//
//   git clone --depth 1 https://github.com/bryllim/workout-guide <carpeta>
//   npm run dibujos -- <carpeta>
//
// Junta las tres posiciones de cada ejercicio en un solo SVG que se mueve, y redondea las
// coordenadas para que pese menos. Solo toma los que usa src/data/defaults.ts (campo `art`).

import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = process.argv[2];
if (!source) {
  console.error('Falta la carpeta de Workout Guide. Ver el comienzo de este archivo.');
  process.exit(1);
}
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'public', 'ejercicios');
const assets = join(source, 'packages', 'workout-guide', 'assets');
const slugs = [...new Set([...readFileSync(join(root, 'src/data/defaults.ts'), 'utf8').matchAll(/art: '([a-z0-9-]+)'/g)].map((m) => m[1]))];

const ARGS = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };
const r = (n) => Math.round(n * 10) / 10;

/**
 * Redondea a un decimal y deja todo relativo al punto anterior. Lo relativo se calcula contra lo que
 * ya se escribió, no contra el original, para que el error de redondeo no se acumule.
 */
function roundPath(d) {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g);
  let text = '';
  const write = (letter, nums) => {
    text += letter + nums.map((n) => String(n).replace(/^(-?)0\./, '$1.')).reduce((s, n) => (s === '' || n[0] === '-' ? s + n : `${s} ${n}`), '');
  };
  let real = [0, 0]; // dónde está el trazo original
  let written = [0, 0]; // dónde quedó el redondeado
  let start = [real, written];
  for (let i = 0; i < tokens.length; ) {
    let command = tokens[i++];
    if (!(command.toLowerCase() in ARGS)) throw new Error(`Comando sin contemplar: ${command}`);
    if (command.toLowerCase() === 'z') {
      text += 'z';
      [real, written] = start;
      continue;
    }
    do {
      const low = command.toLowerCase();
      const n = tokens.slice(i, (i += ARGS[low])).map(Number);
      if (n.length !== ARGS[low] || n.some(Number.isNaN) || (low === 'a' && (n[3] > 1 || n[4] > 1))) throw new Error(`Faltan números en ${command}`);
      const from = command === low ? real : [0, 0];
      const radii = low === 'a' ? n.splice(0, 5) : []; // radios, giro y sentido del arco: no son puntos
      // Todo como puntos: las horizontales y verticales mantienen la otra coordenada.
      const flat = low === 'h' ? [n[0], real[1] - from[1]] : low === 'v' ? [real[0] - from[0], n[0]] : n;
      const absolute = flat.map((v, k) => from[k % 2] + v);
      const relative = absolute.map((v, k) => r(v - written[k % 2]));
      if (low === 'h') relative[1] = 0;
      if (low === 'v') relative[0] = 0;
      write(low, low === 'a' ? [...radii.map(r), ...relative] : low === 'h' ? [relative[0]] : low === 'v' ? [relative[1]] : relative);
      real = absolute.slice(-2);
      written = relative.slice(-2).map((v, k) => r(written[k] + v));
      if (low === 'm') {
        start = [real, written];
        command = command === 'm' ? 'l' : 'L'; // lo que sigue a un "mover" son líneas
      }
    } while (i < tokens.length && !/[a-zA-Z]/.test(tokens[i]));
  }
  return text;
}

function frame(slug, n) {
  const svg = readFileSync(join(assets, slug, `frame-${n}.svg`), 'utf8');
  if (!svg.includes('viewBox="0 0 512 512"')) throw new Error(`${slug}: tamaño inesperado`);
  const body = svg.replace(/^[^]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  const paths = [...body.matchAll(/<path\b([^>]*?)\/?>(?:<\/path>)?/g)];
  if (paths.length === 0 || body.replace(/<path\b[^>]*?\/?>(?:<\/path>)?/g, '').trim()) throw new Error(`${slug}: contenido inesperado`);
  return paths
    .map(([, attrs]) => {
      const evenodd = /fill-rule="evenodd"/.test(attrs) ? ' fill-rule="evenodd"' : '';
      if (/transform=/.test(attrs)) throw new Error(`${slug}: transform sin contemplar`);
      return `<path${evenodd} d="${roundPath(attrs.match(/\bd="([^"]+)"/)[1])}"/>`;
    })
    .join('');
}

// Posición 1, 2, 3, 2 y vuelve a empezar. Quien pidió menos movimiento ve solo la primera.
const STYLE =
  '.b,.c{visibility:hidden}@media (prefers-reduced-motion:no-preference){' +
  '.a{animation:a 3.2s infinite step-end}.b{animation:b 3.2s infinite step-end}.c{animation:c 3.2s infinite step-end}}' +
  '@keyframes a{0%{visibility:visible}25%{visibility:hidden}}' +
  '@keyframes b{0%{visibility:hidden}25%{visibility:visible}50%{visibility:hidden}75%{visibility:visible}}' +
  '@keyframes c{0%{visibility:hidden}50%{visibility:visible}75%{visibility:hidden}}';
const CREDIT =
  'Bryl Lim (Workout Guide, https://github.com/bryllim/workout-guide), a partir de Everkinetic (https://github.com/everkinetic/data). ' +
  'CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/. Cambios: tres posiciones en un archivo, coordenadas redondeadas.';

mkdirSync(out, { recursive: true });
for (const f of readdirSync(out)) if (f.endsWith('.svg')) rmSync(join(out, f));
let total = 0;
for (const slug of slugs) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="#fff"><!-- ${CREDIT} --><style>${STYLE}</style>` +
    `<g class="a">${frame(slug, 1)}</g><g class="b">${frame(slug, 2)}</g><g class="c">${frame(slug, 3)}</g></svg>\n`;
  writeFileSync(join(out, `${slug}.svg`), svg);
  // La miniatura: solo la primera posición, quieta.
  const credit = CREDIT.replace('tres posiciones en un archivo', 'solo la primera posición');
  writeFileSync(
    join(out, `${slug}.mini.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="#fff"><!-- ${credit} --><g>${frame(slug, 1)}</g></svg>\n`,
  );
  total += svg.length;
}
console.log(`${slugs.length} dibujos, ${Math.round(total / 1024)} KB en total, ${Math.round(total / slugs.length / 1024)} KB cada uno`);
