// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sample } from '../core/stats/test-data';
import { DB_NAME, closeDatabase } from '../storage/db';
import { makeRecord, saveMatch } from '../storage/matches';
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
// Tactics: four tabs always in view (Richieste, Partenze, Dettaglio, Criteri).
const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
const rows = () => [...document.querySelectorAll('table[data-table="criteria"] tbody tr')];
const addStructure = (extra?: () => void) => {
  tab('Richieste');
  fireEvent.click(document.querySelector('[data-new-request]')!);
  fireEvent.click(document.querySelector('[data-request-kind="structure"]')!);
  fireEvent.change(screen.getByLabelText('La mia struttura'), { target: { value: 'ATT3' } });
  fireEvent.change(screen.getByLabelText('La loro struttura'), { target: { value: 'ATT2' } });
  fireEvent.click(document.querySelector('[data-block-next]')!);
  fireEvent.change(screen.getByLabelText('Quando vale'), { target: { value: 'first' } });
  fireEvent.change(screen.getByLabelText('Quante fasi'), { target: { value: '1' } });
  extra?.();
  fireEvent.click(screen.getByRole('button', { name: 'Aggiungi la richiesta' }));
};
const withDemo = async () => {
  render(<App />);
  await go('Squadre');
  fireEvent.click(screen.getByRole('button', { name: 'Nuova squadra' })); fireEvent.click(screen.getByRole('button', { name: 'Usa le squadre di esempio' }));
  await go('Tattica');
};
const withStats = async () => {
  const entry = (name: string, cp: number, bp: number, weak?: number) => ({ data: sample(name, cp, bp, 25, weak ?? null), origin: 'manual' as const, savedAt: '' });
  for (const [id, e] of Object.entries({ 'demo-hollywood-blockers': entry('Hollywood Blockers', 0.62, 0.4, 3), 'demo-melodic-spikers': entry('Melodic Spikers', 0.58, 0.38)})) await saveMatch(makeRecord(id, e.data, 'manual'));
};

describe('criteria tab', () => {
  it('without data says which criteria are not available and still orders by the requests', async () => {
    await withDemo();
    addStructure();
    tab('Criteri');
    // it opens on the one criterion that needs no data, with its table; the others say what they need and cannot be pressed
    expect(screen.getByRole('button', { name: 'Secondo le mie richieste' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText(/Mancano i dati di una o di entrambe le squadre/)).toBeTruthy();
    expect(within(document.querySelector('[data-criteria-nodata]') as HTMLElement).getByRole('button', { name: 'Dati' })).toBeTruthy();
    expect(rows()).toHaveLength(12);
    expect(rows()[0]!.textContent).toMatch(/\d/);
    for (const name of ['Secondo i dati (servono i dati)', 'Miglior compromesso (servono i dati)', 'Più robusta (caso peggiore) (servono i dati)']) expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByLabelText('Peso dei dati')).toBeNull();
    // no start is selected until the coach taps one: the save block is there and says to choose a start
    expect(document.querySelector('tr.is-selected')).toBeNull();
    expect(document.querySelectorAll('table[data-table="criteria"] button[aria-pressed="true"]')).toHaveLength(0);
    expect(document.querySelector('[data-action="save-decision"]')).toBeNull();
    expect(document.querySelector('[data-view="coach-save"] [data-save-pick]')!.textContent).toMatch(/Nessuna partenza scelta/);
    // the choice can be saved to the history with the demo teams and no data, once a start is tapped (not the first of the order)
    fireEvent.click(within(rows()[2] as HTMLElement).getByRole('button'));
    expect(rows()[2]!.classList.contains('is-selected')).toBe(true);
    expect(document.querySelector('[data-save-pick]')).toBeNull();
    expect(document.querySelector('[data-action="save-decision"]')).toBeTruthy();
  });

  it('without data and without requests says what is needed, with the two ways out, and no empty table', async () => {
    await withDemo();
    tab('Criteri');
    expect(document.querySelector('table[data-table="criteria"]')).toBeNull();
    expect(document.querySelector('[data-download="criteria-csv"]')).toBeNull();
    expect(within(document.querySelector('[data-criteria-nodata]') as HTMLElement).getByRole('button', { name: 'Dati' })).toBeTruthy();
    fireEvent.click(within(document.querySelector('[data-criteria-norequests]') as HTMLElement).getByRole('button', { name: 'Vai alle richieste' }));
    expect(screen.getByRole('tab', { name: 'Richieste' }).getAttribute('aria-selected')).toBe('true');
  });

  it('with data and a request, shows both axes apart, lets you change criterion and weights, and explains a start', async () => {
    await withStats();
    await withDemo();
    addStructure();
    tab('Criteri');
    await waitFor(() => expect(screen.queryByText(/Mancano i dati/)).toBeNull());
    expect(rows()).toHaveLength(12);
    const firstBy = (name: string) => { fireEvent.click(screen.getByRole('button', { name })); return rows()[0]!.getAttribute('data-start'); };
    const byTactics = firstBy('Secondo le mie richieste');
    const byData = firstBy('Secondo i dati');
    expect(byTactics).toBeTruthy(); expect(byData).toBeTruthy();
    expect(rows()[0]!.textContent).toMatch(/%/); // the estimate, as a percentage, in its own column
    // weights: all on the requests, the compromise follows the requests; all on the data, it follows the data
    fireEvent.click(screen.getByRole('button', { name: 'Miglior compromesso' }));
    fireEvent.change(screen.getByLabelText('Peso dei dati'), { target: { value: '0' } });
    expect(rows()[0]!.getAttribute('data-start')).toBe(byTactics);
    fireEvent.change(screen.getByLabelText('Peso dei dati'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Peso delle richieste'), { target: { value: '0' } });
    expect(rows()[0]!.getAttribute('data-start')).toBe(byData);
    // explanation of the start that was tapped
    fireEvent.click(within(rows()[0] as HTMLElement).getByRole('button'));
    const detail = document.querySelector('[data-view="criteria-detail"]') as HTMLElement;
    expect(detail.textContent).toMatch(/La scelta finale resta tua/);
    expect(detail.textContent).toMatch(/Secondo i dati: 1ª su 12/);
    // the scale note says it is not a probability
    expect(screen.getByText(/non una probabilità/)).toBeTruthy();
  });

  it('keeps a start that misses a must at the bottom for every criterion', async () => {
    await withStats();
    await withDemo();
    addStructure(() => fireEvent.click(within(document.querySelector('form') as HTMLElement).getByRole('switch', { name: /Obbligatoria/ })));
    tab('Criteri');
    await waitFor(() => expect(screen.queryByText(/Mancano i dati/)).toBeNull());
    for (const name of ['Secondo le mie richieste', 'Secondo i dati', 'Miglior compromesso', 'Più robusta (caso peggiore)']) {
      fireEvent.click(screen.getByRole('button', { name }));
      const flags = rows().map((r) => r.classList.contains('not-allowed'));
      expect(flags.some(Boolean)).toBe(true);
      expect(flags.indexOf(true)).toBeGreaterThan(flags.lastIndexOf(false));
    }
  });
});

describe('phase weighting by expected visits', () => {
  it('is off by default, is unavailable without data, and changes the index when chosen with data', async () => {
    await withDemo();
    tab('Richieste');
    fireEvent.click(screen.getByRole('button', { name: 'Apri i pesi' }));
    fireEvent.click(await screen.findByText('Pesi delle priorità'));
    expect((screen.getByRole('button', { name: 'Per frequenza attesa (dai dati)' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/servono i dati di entrambe le squadre/)).toBeTruthy();
    cleanup(); await closeDatabase(); indexedDB.deleteDatabase(DB_NAME);

    await withStats();
    await withDemo();
    tab('Richieste');
    fireEvent.click(document.querySelector('[data-new-request]')!);
    fireEvent.click(document.querySelector('[data-request-kind="structure"]')!);
    fireEvent.change(screen.getByLabelText('La mia struttura'), { target: { value: 'ATT3' } });
    fireEvent.change(screen.getByLabelText('La loro struttura'), { target: { value: 'ATT2' } });
    fireEvent.click(document.querySelector('[data-block-next]')!);
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi la richiesta' }));
    tab('Partenze');
    const scores = () => [...document.querySelectorAll('table[data-table="starts"] tbody tr')].map((r) => r.querySelectorAll('td')[0]!.textContent);
    const before = scores();
    tab('Richieste');
    fireEvent.click(screen.getByRole('button', { name: 'Apri i pesi' }));
    fireEvent.click(await screen.findByText('Pesi delle priorità'));
    await waitFor(() => expect((screen.getByRole('button', { name: 'Per frequenza attesa (dai dati)' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: 'Per frequenza attesa (dai dati)' }));
    await go('Tattica');
    tab('Partenze');
    await waitFor(() => expect(scores()).not.toEqual(before));
    expect(scores().every((x) => /\d/.test(x ?? ''))).toBe(true);
    expect(screen.getByText(/pesate per frequenza attesa/)).toBeTruthy();
  });
});

describe('CSV of the criteria', () => {
  it('downloads the 12 starts with both axes apart, the weights and the engine version', async () => {
    await withStats();
    await withDemo();
    addStructure();
    tab('Criteri');
    await waitFor(() => expect(screen.queryByText(/Mancano i dati/)).toBeNull());
    let blob: Blob | null = null;
    (URL as unknown as { createObjectURL: (b: Blob) => string }).createObjectURL = (b: Blob) => { blob = b; return 'blob:test'; };
    (URL as unknown as { revokeObjectURL: () => void }).revokeObjectURL = () => {};
    fireEvent.click(document.querySelector('[data-download="criteria-csv"]') as HTMLElement);
    const text = await new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.readAsText(blob!); });
    const lines = text.replace(/^\uFEFF/, '').trim().split('\r\n');
    expect(lines).toHaveLength(13);
    expect(lines[0]).toContain('tactical_index,set_win_estimate');
    expect(lines[1]).toMatch(/ovs-9afb5997\/1$/);
    expect(lines.slice(1).every((l) => l.split(',').length === 14)).toBe(true);
  });
});

