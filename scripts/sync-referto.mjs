// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Copies the part of the scoresheet (referto) parser of https://github.com/napo/analisirefertogara that MatchUp
// needs into src/vendor/referto/, at a given release tag, so MatchUp follows it. The copied files are never edited
// here: a fix is made in analisirefertogara and this script is run again with the new tag. Derived from the
// sync script of OpenVolleyScout (same author, AGPL-3.0-or-later), with a smaller list of files.
//
//   node scripts/sync-referto.mjs --tag v0.44
//
// What is NOT copied: the OCR for scoresheets printed as images (tbt-ocr.js and the files that only it uses), which
// needs tesseract.js and several MB of language models. A small stub (tbt-ocr.js, written by this script) takes its
// place and throws an error; MatchUp then tells the user to read that scoresheet at https://refertogara.volleyserve.it.
import { mkdirSync, readFileSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const vendor = join(root, 'src/vendor/referto');
const REPO = 'napo/analisirefertogara';

// Text scoresheets (SNUG, NEWBIT, FIPAV print) and the rally states: nothing else.
const FILES = [
  'polyfills.js', 'pdf.js', 'pdf-worker.js', 'pdf-parser.js', 'import-flags.js', 'libero-lines.js', 'hash.js',
  'newbit-print.js', 'data/newbit-glyphs.json', 'rallies.js', 'on-court.js', 'roster.js', 'rally-state.js',
];

const STUB = `// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Written by scripts/sync-referto.mjs, not copied. The OCR of analisirefertogara (scoresheets printed as images)
// needs tesseract.js and its language models, which MatchUp does not carry. Whoever opens such a PDF gets this error.
const unavailable = () => { throw Error('Formato non riconosciuto: referto stampato come immagine, la lettura con OCR non è inclusa in MatchUp.') }
export const importTbt = unavailable
export const sheetPreviews = unavailable
`;

const args = process.argv.slice(2);
const tag = args[args.indexOf('--tag') + 1];
if (args.indexOf('--tag') < 0 || !/^v\d+(\.\d+){1,2}$/.test(tag ?? '')) {
  console.error('Usage: node scripts/sync-referto.mjs --tag vX.Y');
  process.exit(1);
}

const read = async relative => {
  const response = await fetch(`https://raw.githubusercontent.com/${REPO}/${tag}/${relative}`);
  if (!response.ok) throw new Error(`${relative}: HTTP ${response.status} at ${tag}`);
  return Buffer.from(await response.arrayBuffer());
};
const list = async folder => {
  const response = await fetch(`https://api.github.com/repos/${REPO}/contents/${folder}?ref=${tag}`);
  if (!response.ok) throw new Error(`${folder}: HTTP ${response.status} at ${tag}`);
  return (await response.json()).map(entry => entry.name);
};

const manifest = JSON.parse((await read('webapp/src/parser-files.json')).toString('utf8'));
const missing = FILES.filter(file => !manifest.files.includes(file));
if (missing.length) throw new Error(`Not in the parser of ${tag}: ${missing.join(', ')}`);
const files = new Map();
for (const file of FILES) files.set(join(vendor, file), await read(`webapp/src/${file}`));
const assets = new Map();
for (const folder of manifest.assets) {
  for (const name of await list(`webapp/${folder}`)) {
    assets.set(join(root, 'public', folder.replace(/^public\//, ''), name), await read(`webapp/${folder}/${name}`));
  }
}

// Everything was read: only now the previous copy is replaced. The typings (*.d.ts) are written by hand and survive.
let kept = [];
try { kept = readdirSync(vendor).filter(name => name.endsWith('.d.ts')).map(name => [name, readFileSync(join(vendor, name))]); } catch { /* first run */ }
rmSync(vendor, { recursive: true, force: true });
for (const [path, content] of [...files, ...assets]) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}
mkdirSync(vendor, { recursive: true });
writeFileSync(join(vendor, 'tbt-ocr.js'), STUB);
for (const [name, content] of kept) writeFileSync(join(vendor, name), content);
writeFileSync(join(vendor, 'SOURCE.json'), `${JSON.stringify({
  repository: `https://github.com/${REPO}`,
  tag,
  files: FILES.length,
  stub: ['tbt-ocr.js'],
}, null, 2)}\n`);
console.log(`Copied ${files.size} files and ${assets.size} assets from ${tag}; tbt-ocr.js is a stub.`);
