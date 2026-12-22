#!/usr/bin/env node
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Checks that every installed npm dependency (production and development) has a licence that is
// compatible with AGPL-3.0-or-later; with --cargo, the same for every crate of the native app (src-tauri,
// read with `cargo metadata --locked`). Anything not in the allow-list fails and must be reviewed by a
// person. Usage: node scripts/check-licenses.mjs [--cargo]
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

// Permissive licences, and the weak or same-family copyleft ones, compatible with AGPL-3.0-or-later.
const ALLOWED = new Set([
  'MIT', 'MIT-0', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'Apache-2.0', 'BlueOak-1.0.0', 'CC0-1.0', 'CC-BY-4.0', 'Python-2.0',
  'Unlicense', 'MPL-2.0', 'AGPL-3.0-or-later', 'AGPL-3.0', 'GPL-3.0-or-later', 'GPL-3.0', 'LGPL-3.0-or-later', 'LGPL-3.0', 'OFL-1.1', 'Zlib', 'WTFPL',
  // Permissive licences met among the Rust crates.
  'Unicode-3.0', 'Unicode-DFS-2016', 'CDLA-Permissive-2.0', 'BSL-1.0',
]);
// Packages whose licence field is missing or unusual and that were reviewed by hand (name -> reason).
const REVIEWED = new Map([]);

// Old Cargo manifests write "MIT/Apache-2.0" for "MIT OR Apache-2.0".
const normal = (expression) => String(expression).replace(/\s*\/\s*/g, ' OR ');
const parts = (expression) => String(expression).replace(/[()]/g, ' ').split(/\s+(?:OR|AND|WITH)\s+|\s+/).filter(Boolean);
// "A OR B": it is enough that one of the choices is allowed.
const okExpression = (expression) => normal(expression).split(/\s+OR\s+/).some((alt) => parts(alt).filter((p) => p !== 'WITH').every((id) => ALLOWED.has(id) || /^LLVM-exception$|-exception$/.test(id)));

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

if (process.argv.includes('--cargo')) {
  const meta = JSON.parse(execFileSync('cargo', ['metadata', '--format-version', '1', '--locked', '--manifest-path', 'src-tauri/Cargo.toml'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
  const badCrates = meta.packages.filter((p) => !REVIEWED.has(p.name) && (!p.license || !okExpression(p.license))).map((p) => `${p.name}@${p.version}: ${JSON.stringify(p.license ?? p.license_file ?? null)}`);
  if (badCrates.length) { console.error(`Crate licences to review (${badCrates.length}):\n  ${badCrates.join('\n  ')}`); process.exit(1); }
  console.log(`${meta.packages.length} crates checked: all licences are compatible with AGPL-3.0-or-later.`);
  process.exit(0);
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
