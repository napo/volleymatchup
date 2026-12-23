// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadCoach } from '../storage/coach';
import { DB_NAME, closeDatabase } from '../storage/db';
import { loadToday } from '../storage/today';
import { App } from './App';

beforeEach(() => { Object.defineProperty(navigator, 'language', { value: 'it-IT', configurable: true }); });
afterEach(async () => { cleanup(); await closeDatabase(); indexedDB.deleteDatabase(DB_NAME); });

const q = (sel: string) => document.querySelector(sel) as HTMLElement | null;

async function closeSet(won: boolean, phase?: number) {
  fireEvent.click(screen.getByRole('button', { name: won ? /^Vinto/ : /^Perso/ }));
  if (phase) fireEvent.click(q(`[data-today-phase="${phase}"]`)!);
  await waitFor(() => expect((q('[data-today-close]') as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(q('[data-today-close]')!);
}

describe("today's match", () => {
  it('records sets in a few taps, keeps sensations apart, survives a reopening and goes to 15 in the fifth set', async () => {
    const view = render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Partita di oggi' }));
    await waitFor(() => expect(q('[data-today="on"]')).toBeTruthy());
    expect((q('[data-today-close]') as HTMLButtonElement).disabled).toBe(true);
    await closeSet(true, 3);
    await waitFor(() => expect(q('[data-today-sets]')?.getAttribute('data-today-sets')).toBe('1-0'));
    expect(q('[data-today-set="1"]')?.textContent).toMatch(/25-23/);
    expect(q('[data-today-set="1"]')?.textContent).toMatch(/sensazione/);
    // The next set: the rule says who serves first, the sensation is labelled with its sample.
    expect(q('[data-today-next="2"]')).toBeTruthy();
    expect(q('[data-today-direction="present"]')?.textContent).toMatch(/su 1 set/);
    expect(q('[data-today-nodata]')).toBeTruthy();

    view.unmount();
    await closeDatabase();
    render(<App />);
    await waitFor(() => expect(q('[data-today-sets]')?.getAttribute('data-today-sets')).toBe('1-0'));
    // the page opens on the court: the button beside the wheel says the score and opens the match again
    await waitFor(() => expect(q('[data-today-open]')?.textContent).toBe('Partita di oggi 1-0'));
    fireEvent.click(q('[data-today-open]')!);

    await closeSet(false);
    await waitFor(() => expect(q('[data-today-sets]')?.getAttribute('data-today-sets')).toBe('1-1'));
    await closeSet(true);
    await waitFor(() => expect(q('[data-today-set="3"]')).toBeTruthy());
    await closeSet(false);
    await waitFor(() => expect(q('[data-today-next="5"]')).toBeTruthy());
    expect(q('[data-today-next="5"]')?.textContent).toMatch(/a 15/);
    expect(screen.getByText(/tie-break a 15/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Vinto 15/ }));
    expect(q('.today-score output')?.textContent).toBe('15');
    fireEvent.click(q('[data-today-close]')!);
    await waitFor(() => expect(q('[data-today-over]')?.textContent).toMatch(/3-2/));
    // after the match the sets go into the choice history, once
    fireEvent.click(q('[data-today-history]')!);
    await waitFor(() => expect(q('[data-today-in-history]')).toBeTruthy());
    await waitFor(async () => expect((await loadCoach()).history.filter((d) => d.criterion === 'today')).toHaveLength(5));
    const outcomes = (await loadCoach()).history.map((d) => d.outcome);
    expect(outcomes).toEqual(['won', 'lost', 'won', 'lost', 'won']);
  }, 30000);

  it('started with no team, takes the names of the teams chosen afterwards, until a set is saved', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Partita di oggi' }));
    await waitFor(() => expect(q('#today-title')?.textContent).toMatch(/^Mia squadra - Avversario/));
    fireEvent.click(screen.getByRole('button', { name: 'Squadre' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Usa le squadre di esempio' }));
    fireEvent.click(q('[data-nav="wheel"]')!);
    await waitFor(() => expect(q('#today-title')?.textContent).toMatch(/^Hollywood Blockers - Melodic Spikers/));
    await waitFor(async () => expect((await loadToday())?.ownTeamId).toBe('demo-hollywood-blockers'));
    fireEvent.click(q('[data-today-open]')!);
    expect(screen.getByRole('group', { name: 'Hollywood Blockers' })).toBeTruthy();
    // a set played is a fact: the names written with it stay, also when the teams chosen change
    await closeSet(true);
    await waitFor(() => expect(q('[data-today-sets]')?.getAttribute('data-today-sets')).toBe('1-0'));
    fireEvent.click(screen.getByRole('button', { name: 'Squadre' }));
    fireEvent.click(await waitFor(() => { const el = q('[data-team-own="demo-melodic-spikers"]'); if (!el) throw new Error('no row yet'); return el; }));
    fireEvent.click(q('[data-nav="wheel"]')!);
    expect(await screen.findByLabelText('Partenza Melodic Spikers')).toBeTruthy();
    await waitFor(() => expect(q('#today-title')?.textContent).toMatch(/^Hollywood Blockers - Melodic Spikers/));
    expect((await loadToday())?.ownName).toBe('Hollywood Blockers');
  });

  it('can be folded, and preparing the wheel says what was set, right above the wheel', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Partita di oggi' }));
    await waitFor(() => expect(q('[data-today="on"]')).toBeTruthy());
    // it opens in its tab beside the wheel, not above the hexagon
    expect(screen.getByRole('tab', { name: 'Partita di oggi' }).getAttribute('aria-selected')).toBe('true');
    // the card is a block that closes, with the title and the score as its heading
    const card = q('[data-today="on"]') as HTMLDetailsElement;
    expect(card.tagName).toBe('DETAILS');
    expect(card.open).toBe(true);
    expect(card.querySelector(':scope > summary #today-title')).toBeTruthy();
    await closeSet(true);
    await waitFor(() => expect(q('[data-today-prepare]')).toBeTruthy());
    expect(q('[data-advisor-notice]')).toBeNull();
    fireEvent.click(q('[data-today-prepare]')!);
    const notice = await waitFor(() => { const el = q('[data-advisor-notice="today"]'); if (!el) throw new Error('no notice yet'); return el; });
    expect(notice.getAttribute('role')).toBe('status');
    expect(notice.textContent).toMatch(/Rotellina pronta per il prossimo set: noi in P1 contro P1, batte per primo: loro\./);
    // the card is in the side tab, the notice right above the starts of the wheel, where the result shows
    expect(q('#ws-today-panel')!.contains(card)).toBe(true);
    expect(q('#wheel-main')!.contains(notice)).toBe(true);
    expect(notice.compareDocumentPosition(q('[data-start-select="A"]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // the button next to the wheel carries the score once a set is saved, and opens the same card
    expect(q('[data-today-open] [data-today-open-sets]')?.getAttribute('data-today-open-sets')).toBe('1-0');
    fireEvent.click(screen.getByRole('button', { name: 'Ho capito' }));
    expect(q('[data-advisor-notice]')).toBeNull();
  });
});
