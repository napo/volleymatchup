// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { buildServiceWorker, cacheName, precacheList } from './pwa-plugin';

describe('pwa service worker', () => {
  it('caches the build files, not the worker, the domain file or maps', () => {
    const list = precacheList(['index.html', 'sw.js', 'CNAME', 'assets/a.js', 'assets/a.js.map', 'logo.svg']);
    expect(list).toContain('./assets/a.js');
    expect(list).toContain('./logo.svg');
    expect(list).toContain('./');
    expect(list).toContain('./index.html');
    expect(list.some((f) => /sw\.js|CNAME|\.map/.test(f))).toBe(false);
  });

  it('changes the cache name when a file changes or the version changes', () => {
    const a = cacheName('0.1.0', ['x', 'y']);
    expect(cacheName('0.1.0', ['x', 'y'])).toBe(a);
    expect(cacheName('0.1.0', ['x', 'z'])).not.toBe(a);
    expect(cacheName('0.2.0', ['x', 'y'])).not.toBe(a);
    expect(a.startsWith('matchup-0.1.0-')).toBe(true);
  });

  it('fills every placeholder and produces valid JavaScript', () => {
    const tpl = "const CACHE = '__CACHE__';\nconst FILES = __FILES__;";
    const out = buildServiceWorker(tpl, '0.1.0', ['index.html', 'assets/a.js'], ['h1', 'h2']);
    expect(out).not.toMatch(/__CACHE__|__FILES__/);
    expect(() => new Function(out)).not.toThrow();
  });

  it('the real template keeps the update waiting for the user', async () => {
    const { readFileSync } = await import('node:fs');
    const tpl = readFileSync(new URL('./sw-template.js', import.meta.url), 'utf8');
    expect(tpl).toContain("type === 'SKIP_WAITING'");
    expect(tpl.match(/skipWaiting\(\)/g)).toHaveLength(1);
    expect(tpl).not.toContain(String.fromCharCode(0x2014));
  });
});
