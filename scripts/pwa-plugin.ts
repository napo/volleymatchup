// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';

/** The shell precached at install time: page, manifest, icons, logo and the main chunk.
 * Everything else (lazy sections, the PDF worker, the SQLite engine, fonts) is cached by the
 * service worker at first use, so opening the web app does not download megabytes it may never
 * need; the social preview is only for link previews and is never cached. */
const SHELL = [
  /^index\.html$/,
  /^manifest\.webmanifest$/,
  /^favicon.*$/,
  /^apple-touch-icon\.png$/,
  /^icon-.*$/,
  /^logo.*\.svg$/,
  /^assets\/(index|react|messages)-[^/]+\.(js|css)$/,
];

export function precacheList(files: readonly string[]): string[] {
  return files
    .map((f) => f.split(sep).join('/'))
    .filter((f) => SHELL.some((pattern) => pattern.test(f)))
    .sort()
    .map((f) => (f === 'index.html' ? './' : `./${f}`))
    .concat(['./index.html']);
}

/** Cache name: version of the app plus a hash of the cached files, so any change makes a new cache. */
export function cacheName(version: string, hashes: readonly string[]): string {
  const h = createHash('sha256');
  for (const x of hashes) h.update(x);
  return `matchup-${version}-${h.digest('hex').slice(0, 10)}`;
}

export function buildServiceWorker(template: string, version: string, files: readonly string[], hashes: readonly string[]): string {
  return template
    .replace('__CACHE__', cacheName(version, hashes))
    .replace('__FILES__', JSON.stringify(precacheList(files), null, 2));
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

export function pwaPlugin(version: string): Plugin {
  let outDir = 'dist';
  return {
    name: 'matchup-pwa',
    apply: 'build',
    configResolved(config) { outDir = config.build.outDir; },
    closeBundle() {
      const all = walk(outDir);
      const rel = all.map((p) => relative(outDir, p));
      const hashes = all.map((p) => createHash('sha256').update(readFileSync(p)).digest('hex'));
      const template = readFileSync(new URL('./sw-template.js', import.meta.url), 'utf8');
      writeFileSync(join(outDir, 'sw.js'), buildServiceWorker(template, version, rel, hashes));
    },
  };
}
