// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UpdateInfo } from '../platform/updates';
import { DB_NAME, closeDatabase } from '../storage/db';
import { AppStateProvider } from './app-state';
import { UpdateNotice } from './UpdateNotice';

beforeEach(() => { Object.defineProperty(navigator, 'language', { value: 'it-IT', configurable: true }); });
afterEach(async () => { cleanup(); await closeDatabase(); indexedDB.deleteDatabase(DB_NAME); });

const desktop = { kind: 'desktop', version: '9.9.9', update: {} } as unknown as Extract<UpdateInfo, { kind: 'desktop' }>;

describe('the new-version notice', () => {
  it('desktop: the prominent button downloads and installs at once, with progress', async () => {
    const install = vi.fn(async (_info: unknown, onProgress: (p: number | null) => void) => { onProgress(0.5); });
    render(<AppStateProvider><UpdateNotice info={desktop} onDetails={() => undefined} onLater={() => undefined} install={install as never} /></AppStateProvider>);
    const button = await screen.findByRole('button', { name: 'Scarica e installa' });
    expect(button.className).toContain('primary');
    fireEvent.click(button);
    await waitFor(() => expect(install).toHaveBeenCalledTimes(1));
    expect(document.querySelector('[data-update-progress]')?.textContent).toContain('50%');
    expect(screen.getByRole('button', { name: 'Dettagli' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Più tardi' })).toBeTruthy();
  });

  it('desktop: a failed download is said in the notice and the button can be tried again', async () => {
    const install = vi.fn(async () => { throw new Error('offline'); });
    render(<AppStateProvider><UpdateNotice info={desktop} onDetails={() => undefined} onLater={() => undefined} install={install as never} /></AppStateProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Scarica e installa' }));
    await waitFor(() => expect(document.querySelector('[data-update-error]')).toBeTruthy());
    expect((screen.getByRole('button', { name: 'Scarica e installa' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('android: the prominent button opens the APK download directly', async () => {
    Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (Linux; Android 15)', configurable: true });
    const open = vi.fn(async () => undefined);
    const info: UpdateInfo = { kind: 'mobile', version: '9.9.9', url: 'https://example.test/MatchUp_android-universal.apk' };
    render(<AppStateProvider><UpdateNotice info={info} onDetails={() => undefined} onLater={() => undefined} open={open as never} /></AppStateProvider>);
    const button = await screen.findByRole('button', { name: "Scarica l'APK" });
    expect(button.className).toContain('primary');
    fireEvent.click(button);
    expect(open).toHaveBeenCalledWith('https://example.test/MatchUp_android-universal.apk');
  });
});
