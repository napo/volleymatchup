// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Web/PWA only: registers the offline worker and tells the page when a new version is waiting.
 * The new version is never applied silently: the page asks the user and then calls applyUpdate().
 */
export const pwaSupported = () => typeof navigator !== 'undefined' && 'serviceWorker' in navigator && !(globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;

export async function registerWorker(baseUrl: string, onWaiting: (worker: ServiceWorker) => void): Promise<void> {
  if (!pwaSupported()) return;
  const registration = await navigator.serviceWorker.register(`${baseUrl}sw.js`, { scope: baseUrl });
  // A waiting worker only counts as an update when the page is already controlled: the first install is not an update.
  const announce = (worker: ServiceWorker | null) => { if (worker && navigator.serviceWorker.controller) onWaiting(worker); };
  announce(registration.waiting);
  registration.addEventListener('updatefound', () => {
    const installing = registration.installing;
    installing?.addEventListener('statechange', () => { if (installing.state === 'installed') announce(installing); });
  });
}

/** Ask the waiting worker to take over and reload once it controls the page. */
export function applyUpdate(worker: ServiceWorker): void {
  navigator.serviceWorker.addEventListener('controllerchange', () => globalThis.location.reload(), { once: true });
  worker.postMessage({ type: 'SKIP_WAITING' });
}
