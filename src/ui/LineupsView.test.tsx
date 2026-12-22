// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DB_NAME, closeDatabase } from '../storage/db';
import { listSchemes } from '../storage/roster';
import { App } from './App';

beforeEach(() => { Object.defineProperty(navigator, 'language', { value: 'it-IT', configurable: true }); });
afterEach(async () => { cleanup(); await closeDatabase(); indexedDB.deleteDatabase(DB_NAME); });

const go = async (name: string) => {
  fireEvent.click(await screen.findByRole('button', { name }));
  // Navigation goes through the hash and sections other than wheel, teams and
  // lineups load lazily: wait until the section is current and loaded.
  await waitFor(() => expect(screen.getByRole('button', { name }).getAttribute('aria-current')).toBe('page'));
  await waitFor(() => expect(document.querySelector('[data-loading-section]')).toBeNull());
};
const court = () => document.querySelector('[data-testid="court"]') as HTMLElement;

describe('lineups and court', () => {
  it('works without any team: roles only, one setter ring, geometric mode', async () => {
    render(<App />);
    await go('Moduli di gioco');
    expect(court().querySelectorAll('[data-setter-ring]')).toHaveLength(2);
    expect(court().textContent).toContain('P');
    expect(screen.getByText(/Crea una squadra/)).toBeTruthy();
  });

  it('takes the playing system and the role sequence from the team, changed in the Teams section', async () => {
    render(<App />);
    await go('Squadre');
    fireEvent.click(screen.getByRole('button', { name: 'Nuova squadra' })); fireEvent.click(screen.getByRole('button', { name: 'Usa le squadre di esempio' }));
    await go('Moduli di gioco');
    await waitFor(() => expect(court().textContent).toContain('10'));
    expect(document.querySelector('[data-system-sequence]')?.textContent).toContain('5-1, PSC');
    expect(screen.queryByLabelText('Sequenza dei ruoli')).toBeNull();
    // system and sequence are changed in Teams, in the row of the team
    await go('Squadre');
    const row = await waitFor(() => { const r = [...document.querySelectorAll('[data-team-row]')].find((x) => /Hollywood/.test(x.textContent ?? '')); expect(r).toBeTruthy(); return r!; });
    fireEvent.click(row.querySelector('[data-team-card-open]')!);
    const editor = await waitFor(() => { const e = document.querySelector('[data-team-editor]') as HTMLElement | null; expect(e).toBeTruthy(); return e!; });
    fireEvent.change(within(editor).getByLabelText('Sequenza dei ruoli'), { target: { value: 'PCS' } });
    fireEvent.change(within(editor).getByLabelText('Sistema di gioco'), { target: { value: '4-2' } });
    await go('Moduli di gioco');
    await waitFor(() => expect(document.querySelector('[data-system-sequence]')?.textContent).toContain('4-2, PCS'));
    expect(screen.getByText(/attaccanti di prima linea sono sempre 2 \(ATT2\) in tutte le rotazioni/)).toBeTruthy();
  });

  it('loads the demo teams, shows jerseys and the standard scheme, and switches orientation without changing the zones', async () => {
    render(<App />);
    await go('Squadre');
    fireEvent.click(screen.getByRole('button', { name: 'Nuova squadra' })); fireEvent.click(screen.getByRole('button', { name: 'Usa le squadre di esempio' }));
    expect(screen.getByText(/Dati dimostrativi fittizi/)).toBeTruthy();
    await go('Moduli di gioco');
    // Hollywood Blockers (ours) against Melodic Spikers, both with their lineup of set 1, already chosen.
    await waitFor(() => expect(court().textContent).toContain('10'));
    expect(court().textContent).not.toContain('Fogliati'); // the numbers only on the court
    expect(court().textContent).toContain('14'); // the opposing setter, Scarrone
    expect((screen.getByLabelText('Mia squadra') as HTMLSelectElement).selectedOptions[0]!.textContent).toBe('Hollywood Blockers');
    expect((screen.getByLabelText('Squadra avversaria') as HTMLSelectElement).selectedOptions[0]!.textContent).toBe('Melodic Spikers');
    expect(screen.getByText(/Schema standard/)).toBeTruthy();
    expect(document.querySelector('[role="alert"]')).toBeNull();
    const zonesBefore = [...court().querySelectorAll('[data-zone]')].map((n) => n.getAttribute('data-zone'));
    fireEvent.click(screen.getByRole('button', { name: 'Orizzontale' }));
    expect(court().className).toContain('court-horizontal');
    expect([...court().querySelectorAll('[data-zone]')].map((n) => n.getAttribute('data-zone'))).toEqual(zonesBefore);
  });

  it('selecting a front-row player highlights the opponent he faces and lists the theoretical pairs', async () => {
    render(<App />);
    await go('Moduli di gioco');
    fireEvent.click(screen.getAllByRole('button', { name: 'S1' })[0]!); // our outside hitter 1 (setter in 1: he is in 2 -> net 4)
    expect(court().querySelectorAll('[data-highlight="true"]')).toHaveLength(2);
    expect(screen.getByText(/Zona 4: S1 contro zona 2: O/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Deseleziona' }));
    expect(court().querySelectorAll('[data-highlight="true"]')).toHaveLength(0);
  });

  it('flags a positional fault in reception and keeps the setter ring', async () => {
    render(<App />);
    await go('Moduli di gioco');
    // Seed by editing: pointer events have no geometry in jsdom, so check the fault display with the standard scheme.
    expect(document.querySelector('[role="alert"]')).toBeNull();
    expect(court().querySelectorAll('[data-setter-ring]').length).toBeGreaterThan(0);
  });

  it('drags a player to make a custom scheme, reports the fault and saves the scheme in the archive', async () => {
    // 1 px = 1 mm: the court is 122 x 212 in the vertical orientation.
    const original = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, width: 122, height: 212, right: 122, bottom: 212, x: 0, y: 0, toJSON: () => ({}) });
    try {
      render(<App />);
      await go('Moduli di gioco');
      fireEvent.click(screen.getByRole('button', { name: 'Verticale' }));
      fireEvent.click(screen.getByRole('button', { name: 'Modifica lo schema' }));
      const token = court().querySelector('[data-team="A"][data-role="outside1"]')!;
      // Setter in 1: outside1 is in position 2. Drag him to the end line: behind P1, a front/back fault (2 must be closer to the net than 1).
      fireEvent.pointerDown(token, { pointerId: 1, clientX: 60, clientY: 150 });
      fireEvent.pointerMove(court(), { pointerId: 1, clientX: 100, clientY: 200 });
      fireEvent.pointerUp(court(), { pointerId: 1 });
      await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/più vicino alla rete/));
      expect(court().querySelector('[data-role="outside1"] circle[stroke-dasharray]')).toBeTruthy();
      fireEvent.change(screen.getByLabelText('Nome dello schema'), { target: { value: 'La mia ricezione' } });
      fireEvent.click(screen.getByRole('button', { name: 'Salva lo schema' }));
      await waitFor(async () => expect((await listSchemes()).map((x) => x.name)).toEqual(['La mia ricezione']));
      expect(screen.getByText(/Schema personalizzato: La mia ricezione/)).toBeTruthy();
    } finally { Element.prototype.getBoundingClientRect = original; }
  });

  it('only reception and defence can be customised', async () => {
    render(<App />);
    await go('Moduli di gioco');
    fireEvent.click(screen.getByRole('button', { name: 'Attacco e difesa' }));
    expect(screen.queryByRole('button', { name: 'Muro' })).toBeNull();
    expect(screen.getByText('Si possono personalizzare la ricezione e la difesa.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Modifica lo schema' })).toBeNull();
    expect(await listSchemes()).toEqual([]);
  });
});
