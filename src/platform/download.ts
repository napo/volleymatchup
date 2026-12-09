// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Saves a file on the user's device. In the native apps (Tauri) the system "save as" dialog is
// used; on the web and in the PWA a download link. The native path is not covered by the
// automated tests (it needs the Tauri runtime): see docs/builds.md.

const isTauri = (): boolean => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

async function saveWithTauri(name: string, bytes: Uint8Array): Promise<void> {
  const { save } = await import('@tauri-apps/plugin-dialog');
  const { writeFile } = await import('@tauri-apps/plugin-fs');
  const extension = name.split('.').pop() ?? '';
  const path = await save({ defaultPath: name, filters: extension ? [{ name: extension.toUpperCase(), extensions: [extension] }] : [] });
  if (path) await writeFile(path, bytes);
}

function saveWithLink(name: string, bytes: Uint8Array | string, mime: string): void {
  const blob = new Blob([typeof bytes === 'string' ? bytes : (bytes as BlobPart)], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function downloadBytes(name: string, bytes: Uint8Array | string, mime: string): void {
  if (isTauri()) {
    void saveWithTauri(name, typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes);
    return;
  }
  saveWithLink(name, bytes, mime);
}
