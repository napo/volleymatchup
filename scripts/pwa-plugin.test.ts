// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { buildServiceWorker, cacheName, precacheList } from './pwa-plugin';

describe('pwa service worker', () => {
  it('precaches only the shell, not the lazy chunks or the heavy assets', () => {
    const list = precacheList([
      'index.html', 'sw.js', 'CNAME', 'manifest.webmanifest', 'favicon.svg', 'icon-192.png', 'logo.svg',
      'assets/index-AbC123.js', 'assets/index-AbC123.css', 'assets/react-Rx1.js', 'assets/messages-Mx1.js', 'assets/StatsView-XyZ.js', 'assets/pdf-worker-XyZ.js',
      'assets/sql-wasm-XyZ.wasm', 'standard_fonts/LiberationSans-Regular.ttf', 'social-preview.png',
    ]);
    expect(list).toContain('./');
    expect(list).toContain('./index.html');
    expect(list).toContain('./assets/index-AbC123.js');
    expect(list).toContain('./assets/index-AbC123.css');
    // the shell split in three files: all of them are needed to start offline
    expect(list).toContain('./assets/react-Rx1.js');
    expect(list).toContain('./assets/messages-Mx1.js');
    expect(list).toContain('./manifest.webmanifest');
    expect(list).toContain('./logo.svg');
    expect(list.some((f) => /StatsView|pdf-worker|sql-wasm|standard_fonts|social-preview|sw\.js|CNAME/.test(f))).toBe(false);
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
    const out = buildServiceWorker(tpl, '0.1.0', ['index.html', 'assets/index-a.js'], ['h1', 'h2']);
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
