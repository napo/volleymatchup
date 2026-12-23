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

describe('teams: the first steps of a new coach', () => {
  const checked = (sel: string) => [...document.querySelectorAll<HTMLInputElement>(sel)].filter((x) => x.checked).map((x) => x.getAttribute('aria-label'));
  const make = async (name: string) => {
    fireEvent.click(screen.getByRole('button', { name: 'Nuova squadra' }));
    fireEvent.change(screen.getByLabelText('Nome della squadra'), { target: { value: name } });
    fireEvent.click(document.querySelector('[data-team-create]')!);
    await waitFor(() => expect([...document.querySelectorAll('[data-team-row]')].some((r) => (r.textContent ?? '').includes(name))).toBe(true));
  };

  it('with no team offers the example teams next to "Nuova squadra" and says what to do', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Squadre' }));
    expect(document.querySelector('[data-team-none]')!.textContent).toMatch(/Nessuna squadra salvata\. Crea la tua squadra.*squadre di esempio/);
    // without opening the form of a new team
    expect(document.querySelector('[data-team-new-panel]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Usa le squadre di esempio' }));
    await waitFor(() => expect(document.querySelectorAll('[data-team-row]')).toHaveLength(2));
    expect(document.querySelector('[data-team-data-picked]')!.textContent).toMatch(/Mia squadra: Hollywood Blockers.*Avversaria: Melodic Spikers/);
    // once there are teams the example is offered only inside the form
    expect(screen.queryByRole('button', { name: 'Usa le squadre di esempio' })).toBeNull();
  });

  it('a team made by hand takes the first empty place, mine and then the opponent, and never a place already taken', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Squadre' }));
    await make('Prima');
    // the line of the teams chosen is always there, and says when a place is empty
    expect(document.querySelector('[data-team-data-picked]')!.textContent).toBe('Mia squadra: Prima. Avversaria: nessuna.');
    await make('Seconda');
    expect(document.querySelector('[data-team-data-picked]')!.textContent).toBe('Mia squadra: Prima. Avversaria: Seconda.');
    await make('Terza');
    expect(document.querySelector('[data-team-data-picked]')!.textContent).toBe('Mia squadra: Prima. Avversaria: Seconda.');
    expect(checked('[data-team-own]')).toEqual(['Mia squadra: Prima (non indicato)']);
    expect(checked('[data-team-opp]')).toEqual(['Squadra avversaria: Seconda (non indicato)']);
    // the wheel shows them at once
    fireEvent.click(document.querySelector('[data-nav="wheel"]')!);
    expect(await screen.findByLabelText('Partenza Prima')).toBeTruthy();
    expect(screen.getByLabelText('Partenza Seconda')).toBeTruthy();
  });
});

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
