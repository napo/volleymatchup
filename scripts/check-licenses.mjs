#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Checks that every installed npm dependency (production and development) has a licence that is
// compatible with AGPL-3.0-or-later. Anything not in the allow-list fails and must be reviewed by a
// person. Usage: node scripts/check-licenses.mjs
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

// Permissive licences, and the weak or same-family copyleft ones, compatible with AGPL-3.0-or-later.
const ALLOWED = new Set([
  'MIT', 'MIT-0', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'Apache-2.0', 'BlueOak-1.0.0', 'CC0-1.0', 'CC-BY-4.0', 'Python-2.0',
  'Unlicense', 'MPL-2.0', 'AGPL-3.0-or-later', 'AGPL-3.0', 'GPL-3.0-or-later', 'GPL-3.0', 'LGPL-3.0-or-later', 'LGPL-3.0', 'OFL-1.1', 'Zlib', 'WTFPL',
]);
// Packages whose licence field is missing or unusual and that were reviewed by hand (name -> reason).
const REVIEWED = new Map([]);

const parts = (expression) => String(expression).replace(/[()]/g, ' ').split(/\s+(?:OR|AND|WITH)\s+|\s+/).filter(Boolean);
// "A OR B": it is enough that one of the choices is allowed.
const okExpression = (expression) => String(expression).split(/\s+OR\s+/).some((alt) => parts(alt).filter((p) => p !== 'WITH').every((id) => ALLOWED.has(id) || /^LLVM-exception$|-exception$/.test(id)));

function packagesIn(dir) {
  const found = [];
  for (const name of readdirSync(dir)) {
    if (name.startsWith('.')) continue;
    const path = join(dir, name);
    if (name.startsWith('@')) { found.push(...packagesIn(path)); continue; }
    const manifest = join(path, 'package.json');
    if (existsSync(manifest)) found.push({ path, manifest: JSON.parse(readFileSync(manifest, 'utf8')) });
    const nested = join(path, 'node_modules');
    if (existsSync(nested)) found.push(...packagesIn(nested));
  }
  return found;
}

if (!existsSync('node_modules')) { console.error('Run npm ci first.'); process.exit(1); }
const bad = [];
let count = 0;
for (const { manifest } of packagesIn('node_modules')) {
  count += 1;
  const licence = manifest.license ?? (Array.isArray(manifest.licenses) ? manifest.licenses.map((l) => l.type).join(' OR ') : manifest.licenses?.type);
  if (REVIEWED.has(manifest.name)) continue;
  if (!licence || !okExpression(typeof licence === 'object' ? licence.type : licence)) bad.push(`${manifest.name}@${manifest.version}: ${JSON.stringify(licence)}`);
}
if (bad.length) { console.error(`Licences to review (${bad.length}):\n  ${bad.join('\n  ')}`); process.exit(1); }
console.log(`${count} packages checked: all licences are compatible with AGPL-3.0-or-later.`);
