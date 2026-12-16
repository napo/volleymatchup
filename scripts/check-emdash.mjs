// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// AGENTS.md: never use the em dash character in code, docs, UI text or tests.
// Biome does not check prose, so this small script does: it scans the source,
// the scripts and the documentation (the copied vendor code is excluded) and
// fails listing every line that contains one.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const EM_DASH = '\u2014';
const ROOTS = ['src', 'scripts', 'docs'];
const FILES = ['README.md', 'CHANGELOG.md', 'AGENTS.md'];
const EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.mjs', '.md', '.css', '.html']);
const SKIP_DIRS = new Set(['vendor', 'node_modules', 'dist']);

function walk(dir, out) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (!SKIP_DIRS.has(name)) walk(path, out);
    } else if ([...EXTENSIONS].some((ext) => name.endsWith(ext))) {
      out.push(path);
    }
  }
  return out;
}

const files = [...ROOTS.flatMap((root) => walk(root, [])), ...FILES];
const offenders = [];
for (const file of files) {
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, index) => {
    if (line.includes(EM_DASH)) offenders.push(`${relative('.', file)}:${index + 1}`);
  });
}

if (offenders.length) {
  console.error(`Em dash found (use a hyphen instead, AGENTS.md):\n${offenders.join('\n')}`);
  process.exit(1);
}
console.log(`No em dash in ${files.length} files.`);
