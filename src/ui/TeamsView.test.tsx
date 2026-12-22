// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { newPlayer, newTeam } from '../core/team/team';
import { DB_NAME, closeDatabase } from '../storage/db';
import { listTeams, saveTeam } from '../storage/roster';
import { App } from './App';

beforeEach(() => { Object.defineProperty(navigator, 'language', { value: 'it-IT', configurable: true }); });
afterEach(async () => { cleanup(); await closeDatabase(); indexedDB.deleteDatabase(DB_NAME); });

describe('teams: where a role comes from', () => {
  it('shows a deduced role with Confirm, and a role changed by hand becomes the coach\'s', async () => {
    const team = { ...newTeam('Melodic Spikers'), players: [{ ...newPlayer(7, 'outside1'), roleSource: 'deduced' as const }, { ...newPlayer(9, 'middle1'), roleSource: 'deduced' as const }] };
    await saveTeam(team);
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Squadre' }));
    fireEvent.click(await waitFor(() => { const el = document.querySelector<HTMLElement>(`[data-team-card-open="${team.id}"]`); if (!el) throw new Error('team row not shown yet'); return el; }));
    await waitFor(() => expect(document.querySelectorAll('[data-role-source="deduced"]')).toHaveLength(2));
    fireEvent.click(screen.getAllByRole('button', { name: 'Conferma' })[0]!);
    await waitFor(() => expect(document.querySelectorAll('[data-role-source="deduced"]')).toHaveLength(1));
    fireEvent.change(screen.getAllByLabelText('Ruolo')[1]!, { target: { value: 'opposite' } });
    await waitFor(() => expect(document.querySelectorAll('[data-role-source]')).toHaveLength(0));
    await waitFor(async () => {
      const saved = (await listTeams()).find((x) => x.id === team.id)!;
      expect(saved.players.map((p) => [p.jersey, p.role, p.roleSource])).toEqual([[7, 'outside1', 'coach'], [9, 'opposite', 'coach']]);
    });
  });
});
