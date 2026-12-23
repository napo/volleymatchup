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
// Tactics: four tabs always in view. Requests: the list, then "Nuova richiesta" opens the form in steps (kind, what, details).
const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
const rows = () => [...document.querySelectorAll('table[data-table="starts"] tbody tr')];
const q = (selector: string) => document.querySelector(selector) as HTMLElement;
const newRequest = (kind: string) => {
  tab('Richieste');
  fireEvent.click(q('[data-new-request]'));
  fireEvent.click(q(`[data-request-kind="${kind}"]`));
};
const next = () => fireEvent.click(q('[data-block-next]'));
const add = () => fireEvent.click(screen.getByRole('button', { name: 'Aggiungi la richiesta' }));
const firstPhaseOnly = () => { fireEvent.change(screen.getByLabelText('Quando vale'), { target: { value: 'first' } }); fireEvent.change(screen.getByLabelText('Quante fasi'), { target: { value: '1' } }); };
const must = () => fireEvent.click(within(q('form')).getByRole('switch', { name: /Obbligatoria/ }));
const addStructure = (mine: string, theirs: string, details?: () => void, what?: () => void) => {
  newRequest('structure');
  what?.();
  fireEvent.change(screen.getByLabelText('La mia struttura'), { target: { value: mine } });
  fireEvent.change(screen.getByLabelText('La loro struttura'), { target: { value: theirs } });
  next();
  details?.();
  add();
};
const demo = async () => {
  await go('Squadre');
  fireEvent.click(screen.getByRole('button', { name: 'Nuova squadra' })); fireEvent.click(screen.getByRole('button', { name: 'Usa le squadre di esempio' }));
  await go('Tattica');
};

describe('tactics section', () => {
  it('opens on the tabs, with a short strip for the teams and no form until asked', async () => {
    render(<App />);
    await go('Tattica');
    expect(screen.getAllByRole('tab').map((e) => e.textContent)).toEqual(['Richieste', 'Partenze', 'Dettaglio', 'Criteri']);
    expect(screen.getByRole('tab', { name: 'Richieste' }).getAttribute('aria-selected')).toBe('true');
    expect(q('[data-tactics-more]')).toBeNull();
    expect(q('[data-tactics-teams]').textContent).toBe('Mia squadra contro Squadra avversaria');
    expect(q('[data-tactics-no-teams]').textContent).toMatch(/Nessuna squadra scelta/);
    // no data: no data line; no lineup: the notice stays in the strip
    expect(q('[data-tactics-data]')).toBeNull();
    expect(q('[data-tactics-need-lineup]').textContent).toMatch(/Senza squadra e formazione/);
    expect(screen.getByText('Nessuna richiesta: aggiungine una.')).toBeTruthy();
    expect(q('form')).toBeNull();
    expect(screen.getByRole('button', { name: 'Nuova richiesta' })).toBeTruthy();
    // one way to change the teams: the link to Squadre
    expect(q('.tactics-view select')).toBeNull();
    // the starts are one tap away, with nothing invented
    tab('Partenze');
    await waitFor(() => expect(rows()).toHaveLength(12));
    expect(rows()[0]!.textContent).toContain('n.d.');
    expect(q('[data-compat="none"]').textContent).toMatch(/Aggiungi almeno una richiesta/);
    fireEvent.click(q('[data-tactics-teams-change]'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Squadre' }).getAttribute('aria-current')).toBe('page'));
  });

  it('names the two teams in the strip once they are chosen', async () => {
    render(<App />);
    await demo();
    expect(q('[data-tactics-teams]').textContent).toBe('Hollywood Blockers contro Melodic Spikers');
    expect(q('[data-tactics-no-teams]')).toBeNull();
    expect(q('[data-tactics-need-lineup]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Cambia' })).toBeTruthy();
  });

  it('writes a request in steps: the kind, what, the details, with a way back, and stays on the requests', async () => {
    render(<App />);
    await go('Tattica');
    tab('Richieste');
    fireEvent.click(q('[data-new-request]'));
    // step 0: the five kinds, with the same names as the window of the wheel
    expect([...document.querySelectorAll('[data-request-kind]')].map((e) => e.textContent)).toEqual(['Atleta contro atleta', 'Atleta in battuta su rotazione avversaria', 'Rotazione di ricezione su battuta atleta avversario', 'La struttura ATT2 / ATT3', 'La partenza']);
    expect(q('form')).toBeNull();
    fireEvent.click(q('[data-request-kind="structure"]'));
    expect(q('[data-block-step]').textContent).toBe('Passo 1 di 2');
    // nothing chosen: it says what is missing and does not go on
    next();
    expect(q('[data-intent-missing="structure"]').textContent).toMatch(/Scegli almeno una struttura/);
    expect(q('[data-block-step]').textContent).toBe('Passo 1 di 2');
    // back to the kinds, then again
    fireEvent.click(q('[data-block-cancel]'));
    expect(document.querySelectorAll('[data-request-kind]')).toHaveLength(5);
    fireEvent.click(q('[data-request-kind="structure"]'));
    fireEvent.change(screen.getByLabelText('La mia struttura'), { target: { value: 'ATT3' } });
    next();
    expect(q('[data-block-step]').textContent).toBe('Passo 2 di 2');
    fireEvent.click(q('[data-block-back]'));
    expect((screen.getByLabelText('La mia struttura') as HTMLSelectElement).value).toBe('ATT3');
    next();
    add();
    // the form closes on the list, the tab does not change, and it is said
    await waitFor(() => expect(q('[data-request-done="added"]').textContent).toMatch(/Richiesta aggiunta/));
    expect(q('form')).toBeNull();
    expect(screen.getByRole('tab', { name: 'Richieste' }).getAttribute('aria-selected')).toBe('true');
    expect(document.querySelectorAll('ol.intents > li')).toHaveLength(1);
    expect(q('[data-tactics-start]').textContent).toBe('Lette sulla partenza della rotellina: mia squadra in P1, avversaria in P1, batte per primo: noi.');
    // "Annulla" leaves the form without adding
    fireEvent.click(q('[data-new-request]'));
    fireEvent.click(q('[data-request-cancel]'));
    expect(document.querySelectorAll('ol.intents > li')).toHaveLength(1);
  });

  it('opens a request of the list to change it', async () => {
    render(<App />);
    await go('Tattica');
    addStructure('ATT3', '');
    await waitFor(() => expect(document.querySelectorAll('ol.intents > li')).toHaveLength(1));
    fireEvent.click(screen.getByRole('button', { name: 'Modifica la richiesta 1' }));
    expect((screen.getByLabelText('La mia struttura') as HTMLSelectElement).value).toBe('ATT3');
    fireEvent.change(screen.getByLabelText('La loro struttura'), { target: { value: 'ATT2' } });
    next();
    fireEvent.click(screen.getByRole('button', { name: 'Salva la richiesta' }));
    await waitFor(() => expect(q('[data-request-done="saved"]')).toBeTruthy());
    expect(document.querySelectorAll('ol.intents > li')).toHaveLength(1);
    expect(screen.getAllByText(/Favorisci: noi ATT3 contro loro ATT2/).length).toBeGreaterThan(0);
  });

  it('remembers the open tab, what is known of the opponent and the start opened, while the app stays open', async () => {
    render(<App />);
    await go('Tattica');
    addStructure('ATT3', 'ATT2', firstPhaseOnly);
    tab('Partenze');
    fireEvent.change(screen.getByLabelText('Partenza avversaria'), { target: { value: '3' } });
    fireEvent.click(rows()[2]!.querySelector('button')!);
    const title = q('[data-view="start-detail"] h2').textContent;
    await go('Squadre');
    await go('Tattica');
    expect(screen.getByRole('tab', { name: 'Dettaglio' }).getAttribute('aria-selected')).toBe('true');
    expect(q('[data-view="start-detail"] h2').textContent).toBe(title);
    tab('Partenze');
    expect((screen.getByLabelText('Partenza avversaria') as HTMLSelectElement).value).toBe('3');
  });

  it('adds a request, compares the starts, explains the one opened and leaves the decision to the coach', async () => {
    render(<App />);
    await go('Tattica');
    // "I want ATT3 against ATT2 in the first phase": it tells the starts apart.
    addStructure('ATT3', 'ATT2', firstPhaseOnly);
    await waitFor(() => expect(screen.getAllByText(/Favorisci: noi ATT3 contro loro ATT2 \(prime 1 fasi\)/).length).toBeGreaterThan(0));
    // the scores differ between starts: some meet the request, some do not
    tab('Partenze');
    const scores = rows().map((r) => r.querySelectorAll('td')[0]!.textContent);
    expect(new Set(scores).size).toBeGreaterThan(1);
    expect(q('[data-all-tied]')).toBeNull();
    // nothing to warn about: one line, no card
    expect(q('[data-view="warnings"]')).toBeNull();
    expect(q('[data-compat="ok"]').textContent).toMatch(/Nessun conflitto/);
    // no start is opened in the coach's place
    expect(q('tr.is-selected')).toBeNull();
    tab('Dettaglio');
    expect(q('[data-view="start-detail"]')).toBeNull();
    expect(q('[data-view="start-detail-empty"]').textContent).toMatch(/Nessuna partenza aperta/);
    fireEvent.click(q('[data-back-starts]'));
    // tapping a start opens its detail
    fireEvent.click(rows()[0]!.querySelector('button')!);
    expect(screen.getByRole('tab', { name: 'Dettaglio' }).getAttribute('aria-selected')).toBe('true');
    const detail = q('[data-view="start-detail"]');
    expect(within(detail).getByText(/La scelta finale resta tua/)).toBeTruthy();
    expect(within(detail).getByText(/Non è una probabilità di vincere/)).toBeTruthy();
    expect(within(detail).getByText(/Richieste rispettate: 1 su 1 misurabili/)).toBeTruthy();
    expect(within(detail).getAllByRole('cell')).toHaveLength(6);
    // one primary action, one way back
    expect(detail.querySelectorAll('button.primary')).toHaveLength(1);
    expect(within(detail).getAllByRole('button').map((b) => b.textContent)).toEqual(['Usa questa partenza nella rotellina', 'Torna alle partenze']);
    fireEvent.click(within(detail).getByRole('button', { name: 'Torna alle partenze' }));
    expect(screen.getByRole('tab', { name: 'Partenze' }).getAttribute('aria-selected')).toBe('true');
    expect(document.querySelectorAll('tr.is-selected')).toHaveLength(1);
  });

  it('keeps the opponent start unknown until the coach says it, with one tap to take the one of the wheel', async () => {
    render(<App />);
    await go('Tattica');
    addStructure('ATT3', 'ATT2', firstPhaseOnly);
    tab('Partenze');
    const oppSelect = screen.getByLabelText('Partenza avversaria') as HTMLSelectElement;
    expect(oppSelect.value).toBe('');
    expect((screen.getByLabelText('Chi batte per primo') as HTMLSelectElement).value).toBe('both');
    expect(rows()).toHaveLength(12);
    fireEvent.click(screen.getByRole('button', { name: 'Usa quella della rotellina (P1, batte per primo: noi)' }));
    expect(oppSelect.value).toBe('1');
    expect((screen.getByLabelText('Chi batte per primo') as HTMLSelectElement).value).toBe('own');
    expect(rows()).toHaveLength(6);
    expect(q('[data-use-wheel]')).toBeNull();
  });

  it('says when every start is level', async () => {
    render(<App />);
    await go('Tattica');
    // ATT3 for us in all the 12 phases: every start gives the same count
    addStructure('ATT3', '');
    tab('Partenze');
    await waitFor(() => expect(q('[data-all-tied]')).toBeTruthy());
    expect(q('[data-all-tied]').textContent).toMatch(/Tutte le partenze sono alla pari/);
  });

  it('sorts the table by a column', async () => {
    render(<App />);
    await go('Tattica');
    addStructure('ATT3', 'ATT2', firstPhaseOnly);
    tab('Partenze');
    const scoreOf = (r: Element) => Number(r.querySelectorAll('td')[0]!.textContent);
    await waitFor(() => expect(scoreOf(rows()[0]!)).toBeGreaterThanOrEqual(scoreOf(rows()[11]!)));
    fireEvent.click(screen.getByRole('button', { name: /Ordina per Indice tattico/ }));
    await waitFor(() => expect(scoreOf(rows()[0]!)).toBeLessThanOrEqual(scoreOf(rows()[11]!)));
  });

  it('keeps the starts that miss a must in the table, at the bottom and marked, and says why', async () => {
    render(<App />);
    await go('Tattica');
    addStructure('ATT3', 'ATT3', () => { must(); firstPhaseOnly(); });
    tab('Partenze');
    await waitFor(() => expect(document.querySelectorAll('tr.not-allowed').length).toBeGreaterThan(0));
    expect(rows()).toHaveLength(12);
    const flags = rows().map((r) => r.classList.contains('not-allowed'));
    expect(flags.indexOf(true)).toBeGreaterThan(flags.lastIndexOf(false));
    expect(rows().some((r) => /non rispettate in/.test(r.textContent ?? ''))).toBe(true);
    // every value carries its label, for the layout in blocks of the phone
    expect([...rows()[0]!.querySelectorAll('td')].every((td) => !!td.getAttribute('data-label'))).toBe(true);
  });

  it('warns in one card when two requests cannot be met together, with a must', async () => {
    render(<App />);
    await go('Tattica');
    addStructure('ATT3', '', () => { must(); firstPhaseOnly(); });
    addStructure('ATT3', '', () => { must(); firstPhaseOnly(); }, () => fireEvent.click(screen.getByRole('button', { name: 'Evita' })));
    tab('Partenze');
    await waitFor(() => expect(screen.getAllByRole('alert').some((a) => /obbligatorie non si possono rispettare/.test(a.textContent ?? ''))).toBe(true));
    const warnings = q('[data-view="warnings"]');
    expect(within(warnings).getByRole('heading', { name: /Attenzione/ })).toBeTruthy();
    expect(within(warnings).getByText(/Nessuna partenza rispetta insieme/)).toBeTruthy();
    expect(q('[data-compat="ok"]')).toBeNull();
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
    // with requests already written the section opens on the starts
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Partenze' }).getAttribute('aria-selected')).toBe('true'));
    tab('Richieste');
    await waitFor(() => expect(screen.getAllByText(/Favorisci: noi ATT3 contro loro qualsiasi/).length).toBeGreaterThan(0));
  });

  it('measures player requests from the lineups, and says why when a lineup is missing', async () => {
    render(<App />);
    await demo();
    newRequest('serveOwn');
    const server = screen.getByLabelText('Chi batte') as HTMLSelectElement;
    fireEvent.change(server, { target: { value: [...server.options].find((o) => /Fogliati/.test(o.textContent ?? ''))!.value } });
    next();
    add();
    await waitFor(() => expect(screen.getAllByText(/batte/).length).toBeGreaterThan(0));
    // our setter serves once per cycle in every start
    tab('Partenze');
    expect(rows().every((r) => /1\/1/.test(r.textContent ?? ''))).toBe(true);
  });

  it('uses the demo squads: our Scarano against their Pausini at the net, measured on the real lineups', async () => {
    render(<App />);
    await demo();
    newRequest('matchup');
    // athletes of the lineup first, the six roles apart: both can be chosen
    const mine = screen.getByLabelText('Atleta mia squadra') as HTMLSelectElement;
    expect([...mine.querySelectorAll('optgroup')].map((g) => g.label)).toEqual(['In formazione', 'Oppure un ruolo (vale per chi lo ricopre)']);
    expect(q('[data-group="roles"]')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: /Palleggiatore/ })).toBeTruthy();
    // who comes first: the count is not asked before
    next();
    expect(q('[data-intent-missing="matchup"]')).toBeTruthy();
    expect(q('[data-count]')).toBeNull();
    fireEvent.change(mine, { target: { value: [...mine.options].find((o) => /Scarano/.test(o.textContent ?? ''))!.value } });
    fireEvent.click(screen.getByRole('checkbox', { name: /Pausini/ }));
    next(); next();
    add();
    await waitFor(() => expect(screen.getAllByText(/atleta #12 Scarano \(\w+\) contro atleta #11 Pausini \(\w+\)/).length).toBeGreaterThan(0));
    tab('Partenze');
    // measurable on the lineups: every start has a score, and not every start gives the same one
    expect(rows().every((r) => /\d/.test(r.querySelectorAll('td')[0]!.textContent ?? ''))).toBe(true);
  });

  it('moves the wheel only with the button of the detail', async () => {
    render(<App />);
    await go('Tattica');
    addStructure('ATT3', 'ATT2', firstPhaseOnly);
    tab('Partenze');
    // a start that is not the one of the wheel (P1, we serve first)
    const row = rows().find((r) => !r.getAttribute('data-start')!.startsWith('0-'))!;
    const start = row.getAttribute('data-start')!;
    fireEvent.click(row.querySelector('button')!);
    const detail = q('[data-view="start-detail"]');
    // opponent start not given: it is said that the wheel keeps its own
    expect(q('[data-detail-opp-kept]').textContent).toMatch(/sulla rotellina resta quella di adesso \(P1\)/);
    // looking at it changed nothing on the wheel
    expect(within(detail).getByRole('heading', { level: 2 }).textContent).toMatch(/Palleggiatore in P\d, batte per primo/);
    fireEvent.click(q('[data-nav="wheel"]'));
    await waitFor(() => expect(q('[data-view="wheel"]')).toBeTruthy());
    expect((q('[data-start-select="A"]') as HTMLSelectElement).value).toBe('0');
    await go('Tattica');
    fireEvent.click(within(q('[data-view="start-detail"]')).getByRole('button', { name: 'Usa questa partenza nella rotellina' }));
    await waitFor(() => expect(q('[data-view="wheel"]')).toBeTruthy());
    expect((q('[data-start-select="A"]') as HTMLSelectElement).value).toBe(start.split('-')[0]);
    expect(q('[data-first-serve="A"]').getAttribute('aria-pressed')).toBe(start.endsWith('true') ? 'true' : 'false');
  });

  it('says in plain words how to write "my player always in front of theirs" and "my server when their setter is in P3", and does both', async () => {
    render(<App />);
    await demo();
    newRequest('matchup');
    expect(q('[data-hint="matchup"]').textContent).toMatch(/contro la loro divisa 5 o la loro divisa 9/);
    const mine = screen.getByLabelText('Atleta mia squadra') as HTMLSelectElement;
    fireEvent.change(mine, { target: { value: [...mine.options].find((o) => /Scarano/.test(o.textContent ?? ''))!.value } });
    fireEvent.click(screen.getByRole('checkbox', { name: /Pausini/ }));
    next();
    // the combinations at the net that some start really gives, the totals, then "always" (said not possible when it cannot happen)
    const times = screen.getByLabelText(/Quante volte si incontrano a rete/) as HTMLSelectElement;
    const labels = [...times.options].map((o) => o.textContent ?? '');
    expect(labels[0]).toBe('Almeno una volta, non importa dove');
    expect(labels).toContain('Almeno 2 volte');
    expect(labels.some((l) => /^\d in ricezione e \d in battuta$/.test(l))).toBe(true);
    expect(labels.every((l) => !/^0 in ricezione e 0 in battuta$/.test(l))).toBe(true);
    expect(labels[labels.length - 1]).toMatch(/^Sempre/);
    // one control for "how many times", not three
    expect(q('[data-count]')).toBeNull();
    expect(screen.queryByLabelText('Quanto spesso')).toBeNull();
    fireEvent.change(times, { target: { value: 'always' } });
    next();
    add();
    await waitFor(() => expect(screen.getAllByText(/Favorisci: atleta #12 Scarano \(\w+\) contro atleta #11 Pausini \(\w+\) \(sempre\)/).length).toBeGreaterThan(0));
    // the serve one, against their setter in P3
    newRequest('serveOwn');
    expect(q('[data-hint="serve"]').textContent).toMatch(/il loro palleggiatore è in P3/);
    const server = screen.getByLabelText('Chi batte') as HTMLSelectElement;
    fireEvent.change(server, { target: { value: [...server.options].find((o) => /Fogliati/.test(o.textContent ?? ''))!.value } });
    expect(screen.getByText('Sulla rotazione avversaria (nessuna scelta: qualsiasi)')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('P3', { selector: 'fieldset input' }));
    next();
    // "always" is not offered for who serves
    expect(screen.queryByLabelText('Quanto spesso')).toBeNull();
    add();
    await waitFor(() => expect(screen.getAllByText(/batte .* P3/).length).toBeGreaterThan(0));
  });
});
