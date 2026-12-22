// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadCoach } from '../storage/coach';
import { DB_NAME, closeDatabase } from '../storage/db';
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
});
