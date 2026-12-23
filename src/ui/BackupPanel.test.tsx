// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { newTeam } from '../core/team/team';
import { DB_NAME, closeDatabase } from '../storage/db';
import { saveTeam } from '../storage/roster';
import { App } from './App';
import { noteBackupDone, readBackupDone, rememberInfoTab, requestInfoTab, takeInfoTab } from './info-tab';

beforeEach(() => { Object.defineProperty(navigator, 'language', { value: 'it-IT', configurable: true }); });
afterEach(async () => { cleanup(); sessionStorage.clear(); rememberInfoTab('about'); await closeDatabase(); indexedDB.deleteDatabase(DB_NAME); });

describe('backup panel', () => {
  it('shows what a backup holds before writing anything, and refuses a file that is not a backup', async () => {
    await saveTeam(newTeam('Trento'));
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Informazioni' }));
    fireEvent.click(await screen.findByRole('tab', { name: 'Backup' }));
    const input = (await screen.findByLabelText(/Apri una copia di sicurezza/)) as HTMLInputElement;
    const backup = { format: 'matchup-backup', version: 1, app: 'MatchUp', exportedAt: '2026-12-01T10:00:00Z', teams: [{ id: 't2', name: 'Bologna', players: [] }, { name: 'senza id' }], lineups: [], schemes: [], matches: [], settings: [] };
    fireEvent.change(input, { target: { files: [new File([JSON.stringify(backup)], 'b.json', { type: 'application/json' })] } });
    await waitFor(() => expect(document.querySelector('[data-backup-counts="file"]')?.textContent).toContain('squadre 1'));
    // the counts say that they are the content of the file, and the two ways are told apart: merging is the plain choice, replacing is in red
    expect(document.querySelector('[data-backup-counts="file"]')!.textContent).toMatch(/^Nel file: squadre 1/);
    expect(screen.getByRole('button', { name: 'Unisci' }).className).toBe('primary');
    expect(screen.getByRole('button', { name: 'Sostituisci tutto' }).className).toBe('danger');
    // the file is opened with the same button as "Carica dati", not with the control of the browser
    expect(input.closest('label')!.className).toBe('file');
    expect(document.querySelector('[data-backup-counts="dropped"]')?.textContent).toContain('squadre 1');
    expect(screen.getByRole('button', { name: 'Unisci' })).toBeTruthy();
    fireEvent.change(input, { target: { files: [new File(['{"format":"other"}'], 'x.json')] } });
    await waitFor(() => expect(screen.getByText(/non è una copia di sicurezza/)).toBeTruthy());
  });

  it('after a backup was applied and the page loaded again, Information opens on Data and says once what was done', async () => {
    expect(takeInfoTab()).toBe('about');
    noteBackupDone({ mode: 'merge', counts: { teams: 2, lineups: 1, schemes: 0, matches: 3, settings: 2 } });
    expect(readBackupDone()?.mode).toBe('merge');
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Informazioni' }));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Backup' }).getAttribute('aria-selected')).toBe('true'));
    const said = await waitFor(() => { const el = document.querySelector('[data-backup-message]'); if (!el) throw new Error('no message yet'); return el; });
    expect(said.getAttribute('role')).toBe('status');
    expect(said.textContent).toBe("Copia unita ai dati di questo dispositivo. Nel file c'erano: squadre 2, formazioni 1, schemi 0, partite 3, impostazioni 2.");
    // once: the message is not said again, and the tab shown stays the one to come back to
    expect(readBackupDone()).toBeNull();
    expect(takeInfoTab()).toBe('data');
  });

  it('finds the tab left open again when coming back to Information', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Informazioni' }));
    // the tab of the backup has its own name, not the one of the section "Dati"
    expect(screen.getAllByRole('tab').map((e) => e.textContent)).toEqual(['App', 'Scarica', 'Pesi', 'Backup', 'Crediti']);
    fireEvent.click(await screen.findByRole('tab', { name: 'Backup' }));
    fireEvent.click(screen.getByRole('button', { name: 'FAQ' }));
    await waitFor(() => expect(screen.queryByRole('tab', { name: 'Backup' })).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Informazioni' }));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Backup' }).getAttribute('aria-selected')).toBe('true'));
  });

  it('remembers also a tab opened by another screen (the weights from Tactics)', () => {
    requestInfoTab('weights');
    expect(takeInfoTab()).toBe('weights');
    expect(takeInfoTab()).toBe('weights');
  });

  it('ignores a note that is not one of a backup', () => {
    sessionStorage.setItem('matchup.backup-done', '{"mode":"other"}');
    expect(readBackupDone()).toBeNull();
    sessionStorage.setItem('matchup.backup-done', 'not json');
    expect(readBackupDone()).toBeNull();
    expect(takeInfoTab()).toBe('about');
  });
});
