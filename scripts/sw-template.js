// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
/* MatchUp service worker (generated into dist/sw.js at build time: placeholders are replaced by scripts/pwa-plugin.ts).
 * Offline first: the shell (page, manifest, icons, main chunk) is precached in a versioned cache and
 * everything else is cached at first use. A new version is installed in the background and waits until
 * the user accepts it (message SKIP_WAITING): the open page is never swapped silently. */
const CACHE = '__CACHE__';
const FILES = __FILES__;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('matchup-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(request, { ignoreSearch: true });
      if (hit) return hit;
      try {
        const response = await fetch(request);
        // Lazy sections and heavy assets enter the cache at first use, so they
        // work offline afterwards without weighing on the first opening.
        if (response.ok) void cache.put(request, response.clone());
        return response;
      } catch (error) {
        if (request.mode === 'navigate') {
          const shell = await cache.match(new URL('./index.html', self.location.href).href);
          if (shell) return shell;
        }
        throw error;
      }
    }),
  );
});
