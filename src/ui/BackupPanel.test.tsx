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

beforeEach(() => { Object.defineProperty(navigator, 'language', { value: 'it-IT', configurable: true }); });
afterEach(async () => { cleanup(); await closeDatabase(); indexedDB.deleteDatabase(DB_NAME); });

describe('backup panel', () => {
  it('shows what a backup holds before writing anything, and refuses a file that is not a backup', async () => {
    await saveTeam(newTeam('Trento'));
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Informazioni' }));
    fireEvent.click(await screen.findByRole('tab', { name: 'Dati' }));
    const input = (await screen.findByLabelText(/Apri una copia di sicurezza/)) as HTMLInputElement;
    const backup = { format: 'matchup-backup', version: 1, app: 'MatchUp', exportedAt: '2026-12-01T10:00:00Z', teams: [{ id: 't2', name: 'Bologna', players: [] }, { name: 'senza id' }], lineups: [], schemes: [], matches: [], settings: [] };
    fireEvent.change(input, { target: { files: [new File([JSON.stringify(backup)], 'b.json', { type: 'application/json' })] } });
    await waitFor(() => expect(document.querySelector('[data-backup-counts="file"]')?.textContent).toContain('squadre 1'));
    expect(document.querySelector('[data-backup-counts="dropped"]')?.textContent).toContain('squadre 1');
    expect(screen.getByRole('button', { name: 'Unisci' })).toBeTruthy();
    fireEvent.change(input, { target: { files: [new File(['{"format":"other"}'], 'x.json')] } });
    await waitFor(() => expect(screen.getByText(/non è una copia di sicurezza/)).toBeTruthy());
  });
});
