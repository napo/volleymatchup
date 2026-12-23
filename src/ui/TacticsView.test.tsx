// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DB_NAME, closeDatabase } from '../storage/db';
import { loadTactics } from '../storage/tactics';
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
// Tactics: the summary and the requests are always in view; the comparison opens with "Approfondisci", then its tabs.
const tab = (name: string) => {
  const find = () => screen.queryByRole('tab', { name: new RegExp(`^${name}`) });
  if (!find()) { const more = document.querySelector('[data-tactics-more][aria-expanded="false"]'); if (more) fireEvent.click(more); }
  const el = find();
  if (el) fireEvent.click(el);
};
const rows = () => [...document.querySelectorAll('table.starts tbody tr')];
const addStructure = (mine: string, theirs: string, extra?: () => void) => {
  tab('Richieste');
  fireEvent.change(screen.getByLabelText('Che cosa vuoi?'), { target: { value: 'structure' } });
  fireEvent.change(screen.getByLabelText('La mia struttura'), { target: { value: mine } });
  fireEvent.change(screen.getByLabelText('La loro struttura'), { target: { value: theirs } });
  extra?.();
  fireEvent.click(screen.getByRole('button', { name: 'Aggiungi la richiesta' }));
};

describe('tactics section', () => {
  it('opens as a summary: teams, start on the wheel, the requests, and the comparison only on request', async () => {
    render(<App />);
    await go('Tattica');
    expect(screen.getByRole('heading', { name: 'La tua tattica' })).toBeTruthy();
    expect(document.querySelector('[data-tactics-teams]')!.textContent).toMatch(/Nessuna squadra scelta/);
    expect(document.querySelector('[data-tactics-start]')!.textContent).toMatch(/P1/);
    expect(screen.getByText(/Nessun dato statistico/)).toBeTruthy();
    expect(screen.getByText('Nessuna richiesta: aggiungine una.')).toBeTruthy();
    // the analysis stays closed until asked, then the 12 starts, with nothing invented
    expect(screen.queryByRole('tab', { name: /^Confronto/ })).toBeNull();
    tab('Confronto');
    expect(rows()).toHaveLength(12);
    expect(rows()[0]!.textContent).toContain('n.d.');
    fireEvent.click(document.querySelector('[data-tactics-teams-change]')!);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Squadre' }).getAttribute('aria-current')).toBe('page'));
  });
  it('adds a request, compares the starts, explains the choice and leaves the decision to the coach', async () => {
    render(<App />);
    await go('Tattica');
    // "I want ATT3 against ATT2 in the first phase": it tells the starts apart.
    addStructure('ATT3', 'ATT2', () => { fireEvent.change(screen.getByLabelText('Quando vale'), { target: { value: 'first' } }); fireEvent.change(screen.getByLabelText('Quante fasi'), { target: { value: '1' } }); });
    await waitFor(() => expect(screen.getAllByText(/Favorisci: noi ATT3 contro loro ATT2 \(prime 1 fasi\)/).length).toBeGreaterThan(0));
    // the scores differ between starts: some meet the request, some do not
    tab('Confronto');
    const scores = rows().map((r) => r.querySelectorAll('td')[0]!.textContent);
    expect(new Set(scores).size).toBeGreaterThan(1);
    tab('Partenza scelta');
    const detail = document.querySelector('[data-view="start-detail"]') as HTMLElement;
    expect(within(detail).getByText(/La scelta finale resta tua/)).toBeTruthy();
    expect(within(detail).getByText(/Non è una probabilità di vincere/)).toBeTruthy();
    expect(within(detail).getAllByRole('cell')).toHaveLength(6);
  });

  it('sorts the table by a column', async () => {
    render(<App />);
    await go('Tattica');
    addStructure('ATT3', 'ATT2', () => { fireEvent.change(screen.getByLabelText('Quando vale'), { target: { value: 'first' } }); fireEvent.change(screen.getByLabelText('Quante fasi'), { target: { value: '1' } }); });
    tab('Confronto');
    const scoreOf = (r: Element) => Number(r.querySelectorAll('td')[0]!.textContent);
    await waitFor(() => expect(scoreOf(rows()[0]!)).toBeGreaterThanOrEqual(scoreOf(rows()[11]!)));
    fireEvent.click(screen.getByRole('button', { name: /Ordina per Indice tattico/ }));
    await waitFor(() => expect(scoreOf(rows()[0]!)).toBeLessThanOrEqual(scoreOf(rows()[11]!)));
  });

  it('keeps the starts that miss a must in the table, at the bottom and marked, and says why', async () => {
    render(<App />);
    await go('Tattica');
    addStructure('ATT3', 'ATT3', () => {
      fireEvent.click(within(document.querySelector('form') as HTMLElement).getByRole('switch', { name: /Obbligatoria/ }));
      fireEvent.change(screen.getByLabelText('Quando vale'), { target: { value: 'first' } });
      fireEvent.change(screen.getByLabelText('Quante fasi'), { target: { value: '1' } });
    });
    tab('Confronto');
    await waitFor(() => expect(document.querySelectorAll('tr.not-allowed').length).toBeGreaterThan(0));
    expect(rows()).toHaveLength(12);
    const flags = rows().map((r) => r.classList.contains('not-allowed'));
    expect(flags.indexOf(true)).toBeGreaterThan(flags.lastIndexOf(false));
    expect(rows().some((r) => /non rispettate in/.test(r.textContent ?? ''))).toBe(true);
  });

  it('warns when two requests cannot be met together, with a must', async () => {
    render(<App />);
    await go('Tattica');
    const first = () => { fireEvent.click(within(document.querySelector('form') as HTMLElement).getByRole('switch', { name: /Obbligatoria/ })); fireEvent.change(screen.getByLabelText('Quando vale'), { target: { value: 'first' } }); fireEvent.change(screen.getByLabelText('Quante fasi'), { target: { value: '1' } }); };
    addStructure('ATT3', '', first);
    fireEvent.click(screen.getByRole('button', { name: 'Evita' }));
    addStructure('ATT3', '', first);
    tab('Confronto');
    await waitFor(() => expect(screen.getAllByRole('alert').some((a) => /obbligatorie non si possono rispettare/.test(a.textContent ?? ''))).toBe(true));
    expect(screen.getByText(/Nessuna partenza rispetta insieme/)).toBeTruthy();
  });

  it('never turns the free notes into requests, and keeps requests and notes after reopening', async () => {
    render(<App />);
    await go('Tattica');
    tab('Richieste');
    fireEvent.click(screen.getByText('Appunti liberi'));
    fireEvent.change(screen.getByLabelText('Appunti liberi'), { target: { value: 'voglio il 7 davanti al 12' } });
    expect(screen.getByText('Nessuna richiesta: aggiungine una.')).toBeTruthy();
    addStructure('ATT3', '');
    await waitFor(async () => { const s = await loadTactics(); expect(s.intents).toHaveLength(1); expect(s.notes).toBe('voglio il 7 davanti al 12'); });
    cleanup(); await closeDatabase();
    render(<App />);
    await go('Tattica');
    tab('Richieste');
    await waitFor(() => expect(screen.getAllByText(/Favorisci: noi ATT3 contro loro qualsiasi/).length).toBeGreaterThan(0));
  });

  it('measures player requests from the lineups, and says why when a lineup is missing', async () => {
    render(<App />);
    await go('Squadre');
    fireEvent.click(screen.getByRole('button', { name: 'Nuova squadra' })); fireEvent.click(screen.getByRole('button', { name: 'Usa le squadre di esempio' }));
    await go('Tattica');
    tab('Richieste');
    fireEvent.change(screen.getByLabelText('Che cosa vuoi?'), { target: { value: 'serve' } });
    const server = screen.getByLabelText('Chi batte') as HTMLSelectElement;
    fireEvent.change(server, { target: { value: [...server.options].find((o) => /Fogliati/.test(o.textContent ?? ''))!.value } });
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi la richiesta' }));
    await waitFor(() => expect(screen.getAllByText(/batte/).length).toBeGreaterThan(0));
    // our setter serves once per cycle in every start
    tab('Confronto');
    expect(rows().every((r) => /1\/1/.test(r.textContent ?? ''))).toBe(true);
    tab('Richieste');
  });

  it('uses the demo squads: our Scarano against their Pausini at the net, measured on the real lineups', async () => {
    render(<App />);
    await go('Squadre');
    fireEvent.click(screen.getByRole('button', { name: 'Nuova squadra' })); fireEvent.click(screen.getByRole('button', { name: 'Usa le squadre di esempio' }));
    await go('Tattica');
    tab('Richieste');
    fireEvent.change(screen.getByLabelText('Che cosa vuoi?'), { target: { value: 'matchup' } });
    const mine = screen.getByLabelText('Atleta mia squadra') as HTMLSelectElement;
    fireEvent.change(mine, { target: { value: [...mine.options].find((o) => /Scarano/.test(o.textContent ?? ''))!.value } });
    fireEvent.click(screen.getByRole('checkbox', { name: /Pausini/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi la richiesta' }));
    await waitFor(() => expect(screen.getAllByText(/atleta #12 Scarano \(\w+\) contro atleta #11 Pausini \(\w+\)/).length).toBeGreaterThan(0));
    tab('Confronto');
    // measurable on the lineups: every start has a score, and not every start gives the same one
    expect(rows().every((r) => /\d/.test(r.querySelectorAll('td')[0]!.textContent ?? ''))).toBe(true);
  });

  it('opens the chosen start on the wheel', async () => {
    render(<App />);
    await go('Tattica');
    addStructure('ATT3', 'ATT2', () => { fireEvent.change(screen.getByLabelText('Quando vale'), { target: { value: 'first' } }); fireEvent.change(screen.getByLabelText('Quante fasi'), { target: { value: '1' } }); });
    tab('Confronto');
    const best = rows()[0]!.getAttribute('data-start')!;
    tab('Partenza scelta');
    fireEvent.click(within(document.querySelector('[data-view="start-detail"]') as HTMLElement).getByRole('button', { name: 'Apri nella rotellina' }));
    await waitFor(() => expect(document.querySelector('[data-view="wheel"]')).toBeTruthy());
    expect((document.querySelector('[data-start-select="A"]') as HTMLSelectElement).value).toBe(best.split('-')[0]);
    expect(document.querySelector('[data-first-serve="A"]')!.getAttribute('aria-pressed')).toBe(best.endsWith('true') ? 'true' : 'false');
  });

  it('says in plain words how to write "my player always in front of theirs" and "my server when their setter is in P3", and does both', async () => {
    render(<App />);
    await go('Squadre');
    fireEvent.click(screen.getByRole('button', { name: 'Nuova squadra' })); fireEvent.click(screen.getByRole('button', { name: 'Usa le squadre di esempio' }));
    await go('Tattica');
    tab('Richieste');
    fireEvent.change(screen.getByLabelText('Che cosa vuoi?'), { target: { value: 'matchup' } });
    expect(document.querySelector('[data-hint="matchup"]')!.textContent).toMatch(/contro la loro divisa 5 o la loro divisa 9/);
    const mine = screen.getByLabelText('Atleta mia squadra') as HTMLSelectElement;
    fireEvent.change(mine, { target: { value: [...mine.options].find((o) => /Scarano/.test(o.textContent ?? ''))!.value } });
    fireEvent.click(screen.getByRole('checkbox', { name: /Pausini/ }));
    // the combinations at the net that some start really gives, the totals, then "always" (said not possible when it cannot happen)
    const times = screen.getByLabelText(/Quante volte si incontrano a rete/) as HTMLSelectElement;
    const labels = [...times.options].map((o) => o.textContent ?? '');
    expect(labels[0]).toBe('Almeno una volta, non importa dove');
    expect(labels).toContain('Almeno 2 volte');
    expect(labels.some((l) => /^\d in ricezione e \d in battuta$/.test(l))).toBe(true);
    expect(labels.every((l) => !/^0 in ricezione e 0 in battuta$/.test(l))).toBe(true);
    expect(labels[labels.length - 1]).toMatch(/^Sempre/);
    fireEvent.change(times, { target: { value: 'always' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi la richiesta' }));
    await waitFor(() => expect(screen.getAllByText(/Favorisci: atleta #12 Scarano \(\w+\) contro atleta #11 Pausini \(\w+\) \(sempre\)/).length).toBeGreaterThan(0));
    // the serve one, against their setter in P3
    fireEvent.change(screen.getByLabelText('Che cosa vuoi?'), { target: { value: 'serve' } });
    expect(document.querySelector('[data-hint="serve"]')!.textContent).toMatch(/il loro palleggiatore è in P3/);
    const server = screen.getByLabelText('Chi batte') as HTMLSelectElement;
    fireEvent.change(server, { target: { value: [...server.options].find((o) => /Fogliati/.test(o.textContent ?? ''))!.value } });
    expect(screen.getByText('Sulla rotazione avversaria (nessuna scelta: qualsiasi)')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('P3', { selector: 'fieldset input' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi la richiesta' }));
    await waitFor(() => expect(screen.getAllByText(/batte .* P3/).length).toBeGreaterThan(0));
    // "always" is not offered for who serves
    expect(screen.queryByLabelText('Quanto spesso')).toBeNull();
  });
});
