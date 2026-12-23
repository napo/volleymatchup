// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { phasesOf } from '../core/clash/phases';
import { DB_NAME, closeDatabase } from '../storage/db';
import { loadTactics } from '../storage/tactics';
import { App } from './App';

beforeEach(() => { Object.defineProperty(navigator, 'language', { value: 'it-IT', configurable: true }); });
afterEach(async () => { cleanup(); await closeDatabase(); indexedDB.deleteDatabase(DB_NAME); });

const loadDemo = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Squadre' }));
  fireEvent.click(screen.getByRole('button', { name: 'Nuova squadra' })); fireEvent.click(screen.getByRole('button', { name: 'Usa le squadre di esempio' }));
  fireEvent.click(screen.getByRole('button', { name: 'MatchUp: vai alla rotellina' }));
  fireEvent.click(await screen.findByRole('tab', { name: 'Richieste' }));
};
const q = (selector: string) => document.querySelector(selector) as HTMLElement;
const panel = () => q('[data-view="tactics-panel"]');
/** The requests are written in the tab itself with the steps of the Tactics section: the list, the kind, the form in steps. */
const newRequest = (kind: string) => {
  fireEvent.click(q('[data-view="tactics-panel"] [data-new-request]'));
  fireEvent.click(q(`[data-view="tactics-panel"] [data-request-kind="${kind}"]`));
};
const next = () => fireEvent.click(q('[data-block-next]'));
const add = () => fireEvent.click(within(panel()).getByRole('button', { name: 'Aggiungi la richiesta' }));
const addStructure = (mine: string, theirs: string, what?: () => void) => {
  newRequest('structure');
  what?.();
  fireEvent.change(within(panel()).getByLabelText('La mia struttura'), { target: { value: mine } });
  if (theirs) fireEvent.change(within(panel()).getByLabelText('La loro struttura'), { target: { value: theirs } });
  next();
  add();
};
const request = () => waitFor(() => { const r = panel().querySelector('[data-request]'); if (!r) throw new Error('no request'); return r as HTMLElement; });
const marks = () => [...document.querySelectorAll('.wheel-stage text[data-want]')].map((n) => ({ phase: Number(n.getAttribute('data-phase')), want: Number(n.getAttribute('data-want')), avoid: Number(n.getAttribute('data-avoid')) }));

describe('the tactics on the main page', () => {
  it('is the default start: no request, nothing pre-entered, the wheel shows no mark, the structure counts are there', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Richieste' }));
    expect(document.querySelector('[data-view="tactics-panel"] [data-empty]')).toBeTruthy();
    expect(document.querySelectorAll('[data-request]')).toHaveLength(0);
    expect(marks()).toHaveLength(0);
    expect(document.querySelector('[data-marks-legend]')).toBeNull();
    expect(document.querySelectorAll('[data-clash]')).toHaveLength(4);
    const state = await loadTactics();
    expect(state.intents).toEqual([]);
  });

  it('writes a request in the tab itself with the steps of the Tactics section: list, kind, form in steps with a way back, no window', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Richieste' }));
    // the list first: no form, no select of the kind
    expect(panel().querySelector('form')).toBeNull();
    expect(screen.queryByLabelText('Che cosa vuoi?')).toBeNull();
    fireEvent.click(within(panel()).getByRole('button', { name: 'Nuova richiesta' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect([...panel().querySelectorAll('[data-request-kind]')].map((e) => e.textContent)).toEqual(['Atleta contro atleta', 'Atleta in battuta su rotazione avversaria', 'Rotazione di ricezione su battuta atleta avversario', 'La struttura ATT2 / ATT3', 'La partenza']);
    expect(panel().querySelector('form')).toBeNull();
    fireEvent.click(q('[data-request-kind="structure"]'));
    expect(q('[data-block-step]').textContent).toBe('Passo 1 di 2');
    expect(within(panel()).getByRole('button', { name: 'Evita' })).toBeTruthy();
    expect(within(panel()).getByRole('button', { name: 'Favorisci' })).toBeTruthy();
    expect(within(panel()).queryByText(/palleggiatore a muro/i)).toBeNull();
    // back to the kinds, then on to the details and back again
    fireEvent.click(q('[data-block-cancel]'));
    expect(panel().querySelectorAll('[data-request-kind]')).toHaveLength(5);
    fireEvent.click(q('[data-request-kind="structure"]'));
    fireEvent.change(within(panel()).getByLabelText('La mia struttura'), { target: { value: 'ATT3' } });
    next();
    expect(q('[data-block-step]').textContent).toBe('Passo 2 di 2');
    expect(within(panel()).getByRole('switch', { name: /Obbligatoria/ }).getAttribute('aria-checked')).toBe('false');
    fireEvent.click(q('[data-block-back]'));
    expect((within(panel()).getByLabelText('La mia struttura') as HTMLSelectElement).value).toBe('ATT3');
    // "Annulla" leaves the form without adding; the structure counts never left the panel
    fireEvent.click(q('[data-request-cancel]'));
    expect(panel().querySelector('form')).toBeNull();
    expect(panel().querySelectorAll('[data-request]')).toHaveLength(0);
    expect(panel().querySelectorAll('[data-clash]')).toHaveLength(4);
  });

  it('changes a request of the list with "Modifica", in the same form', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Richieste' }));
    addStructure('ATT3', '');
    await request();
    expect(q('[data-request-done="added"]').textContent).toMatch(/Richiesta aggiunta/);
    fireEvent.click(within(panel()).getByRole('button', { name: 'Modifica la richiesta 1' }));
    expect((within(panel()).getByLabelText('La mia struttura') as HTMLSelectElement).value).toBe('ATT3');
    fireEvent.change(within(panel()).getByLabelText('La loro struttura'), { target: { value: 'ATT2' } });
    next();
    fireEvent.click(within(panel()).getByRole('button', { name: 'Salva la richiesta' }));
    await waitFor(() => expect(q('[data-request-done="saved"]')).toBeTruthy());
    expect(panel().querySelectorAll('[data-request]')).toHaveLength(1);
    expect(within(panel()).getAllByText(/Favorisci: noi ATT3 contro loro ATT2/).length).toBeGreaterThan(0);
  });

  it('a request of the structure marks on the wheel the phases where it happens, with a symbol, and counts them over the 12', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Richieste' }));
    addStructure('ATT3', 'ATT2');
    // P1 against P1, our team serving: ATT3 against ATT2 happens in 1 phase of the 12
    await waitFor(() => expect(marks()).toHaveLength(1));
    expect(marks()[0]).toMatchObject({ want: 1, avoid: 0 });
    expect(document.querySelector('.wheel-stage text[data-want="1"]')!.textContent).toContain('✓');
    expect(document.querySelector('[data-marks-legend]')).toBeTruthy();
    expect(within(await request()).getByText('1 fase su 12')).toBeTruthy();
    // the strip of the request lists the phase, and clicking it chooses the phase of the wheel and of the court
    const cell = panel().querySelector('[data-phase-cell][data-on="true"] button') as HTMLElement;
    fireEvent.click(cell);
    const phase = marks()[0]!.phase;
    await waitFor(() => expect(document.querySelector('[data-phase-summary] strong')!.textContent).toBe(`Fase ${phase} di 12`));
    // and the court says it, in words, for that phase
    expect(document.querySelector('[data-view="phase-requests"] li[data-on="want"]')).toBeTruthy();
  });

  it('marks a situation to avoid with ! and not with the mark of the ones asked for', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Richieste' }));
    addStructure('ATT2', '', () => fireEvent.click(within(panel()).getByRole('button', { name: 'Evita' })));
    await waitFor(() => expect(marks().length).toBeGreaterThan(0));
    expect(marks().every((m) => m.avoid === 1 && m.want === 0)).toBe(true);
    expect(document.querySelector('.wheel-stage text[data-avoid="1"]')!.textContent).toContain('!');
    expect(document.querySelector('.wheel-stage text[data-avoid="1"]')!.textContent).not.toContain('✓');
  });

  it('my athlete in front of one or more opponents: the count of each one and of all together, on the real lineups', async () => {
    render(<App />);
    await loadDemo();
    newRequest('matchup');
    expect(q('[data-block-step]').textContent).toBe('Passo 1 di 3');
    const mine = within(panel()).getByLabelText('Atleta mia squadra') as HTMLSelectElement;
    fireEvent.change(mine, { target: { value: [...mine.options].find((o) => /Scarano/.test(o.textContent ?? ''))!.value } });
    const boxes = within(panel()).getAllByRole('checkbox').filter((b) => b.closest('fieldset')?.querySelector('legend')?.textContent === 'Squadra avversaria');
    expect(boxes.length).toBeGreaterThanOrEqual(5);
    fireEvent.click(boxes[0]!); fireEvent.click(boxes[1]!);
    next(); next(); add();
    const made = await request();
    const together = Number(made.getAttribute('data-count'));
    const parts = [...made.querySelectorAll('[data-breakdown] li')].map((li) => Number(/(\d+) su 12/.exec(li.textContent ?? '')![1]));
    expect(parts).toHaveLength(2);
    // two different opponents are never in front of the same athlete in the same phase: the counts add up
    expect(parts[0]! + parts[1]!).toBe(together);
    expect(marks().reduce((a, m) => a + m.want, 0)).toBe(together);
  });

  it('keeps the requests after reopening the app', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Richieste' }));
    addStructure('ATT3', '');
    await waitFor(() => expect(document.querySelectorAll('[data-request]').length).toBeGreaterThan(0));
    await waitFor(async () => expect((await loadTactics()).intents).toHaveLength(1));
    cleanup();
    await closeDatabase();
    render(<App />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Richieste' }));
    await waitFor(() => expect(document.querySelectorAll('[data-view="tactics-panel"] [data-request]').length).toBe(1));
  });

  it('without teams and lineups a request names the roles (P, O, S1, S2, C1, C2) and is measured all the same', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Richieste' }));
    expect(within(panel()).getByText(/Senza squadra e formazione puoi indicare i ruoli/)).toBeTruthy();
    newRequest('matchup');
    const mine = within(panel()).getByLabelText('Atleta mia squadra') as HTMLSelectElement;
    expect([...mine.options].map((o) => o.textContent)).toEqual(['-', 'P - Palleggiatore', 'S1 - Schiacciatore 1', 'C2 - Centrale 2', 'O - Opposto', 'S2 - Schiacciatore 2', 'C1 - Centrale 1']); // the order of the rotation, from the setter
    fireEvent.change(mine, { target: { value: 'role:middle1' } });
    fireEvent.click(within(panel()).getByRole('checkbox', { name: /^C1/ }));
    fireEvent.click(within(panel()).getByRole('checkbox', { name: /^C2/ }));
    next(); next(); add();
    const made = await request();
    expect(made.textContent).toContain('Favorisci: atleta C1 contro atleta C1 o C2');
    expect(made.querySelector('[data-unresolved]')).toBeNull();
    // C1 faces C1 or C2 whenever the two centres meet: 3 pairs in each phase, one of them is the centres' pair in 3
    expect(Number(made.getAttribute('data-count'))).toBeGreaterThan(0);
  });

  it('with the lineups chosen the athletes are named with jersey, name and role', async () => {
    render(<App />);
    await loadDemo();
    expect(panel().querySelector('[data-need-lineup]')).toBeNull();
    newRequest('matchup');
    const mine = within(panel()).getByLabelText('Atleta mia squadra') as HTMLSelectElement;
    const text = [...mine.options].map((o) => o.textContent ?? '');
    expect(text.some((x) => /^#12 Scarano \(\w+\)$/.test(x))).toBe(true);
    expect(text).toContain('C1 - Centrale 1');
  });

  it('shows the 12 phases of a request by rotation of ours: Px, then the phase where we receive and the one where we serve', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Richieste' }));
    addStructure('ATT3', '');
    const grid = await waitFor(() => { const g = panel().querySelector('.phase-grid'); if (!g) throw new Error('no grid'); return g as HTMLElement; });
    const groups = [...grid.querySelectorAll('.rot')];
    expect(groups.map((g) => g.getAttribute('data-rotation'))).toEqual(['1', '6', '5', '4', '3', '2']);
    expect(groups.map((g) => g.querySelector('.rot-name')!.textContent)).toEqual(['P1', 'P6', 'P5', 'P4', 'P3', 'P2']);
    expect(grid.querySelectorAll('[data-phase-cell]')).toHaveLength(12);
    const phases = phasesOf(0, 0, true);
    for (const g of groups) {
      const cells = [...g.querySelectorAll('[data-phase-cell]')];
      expect(cells.map((c) => c.getAttribute('data-kind'))).toEqual(['receive', 'serve']);
      expect(cells.map((c) => c.textContent?.charAt(0))).toEqual(['R', 'B']);
      const pos = Number(g.getAttribute('data-rotation'));
      expect(cells.map((c) => Number(c.getAttribute('data-phase-cell')))).toEqual([false, true].map((serving) => phases.find((p) => p.A.setterPosition === pos && p.aServes === serving)!.index));
    }
  });

  it('a request of the serve is read only where we serve: the receive cells are not drawn, each cell says the rotation of the opponents', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Richieste' }));
    newRequest('serveOwn');
    // the side was chosen with the kind: it is not asked again
    expect(within(panel()).queryByLabelText('Chi è in battuta')).toBeNull();
    fireEvent.change(within(panel()).getByLabelText('Chi batte'), { target: { value: 'role:setter' } });
    next(); add();
    const grid = await waitFor(() => { const g = panel().querySelector('.phase-grid'); if (!g) throw new Error('no grid'); return g as HTMLElement; });
    const cells = [...grid.querySelectorAll('[data-phase-cell]')];
    expect(cells).toHaveLength(6);
    expect(cells.every((c) => c.getAttribute('data-kind') === 'serve')).toBe(true);
    expect(grid.querySelectorAll('[data-kind="receive"]')).toHaveLength(0);
    const phases = phasesOf(0, 0, true);
    for (const c of cells) {
      const p = phases[Number(c.getAttribute('data-phase-cell'))]!;
      expect(p.aServes).toBe(true);
      expect(c.textContent).toContain('P' + p.B.setterPosition);
    }
  });

  it('deletes a request with the word Elimina, not with a letter', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Richieste' }));
    addStructure('ATT3', '');
    const del = await within(panel()).findByRole('button', { name: 'Elimina la richiesta 1' });
    expect(del.textContent).toBe('Elimina');
    fireEvent.click(del);
    await waitFor(() => expect(panel().querySelectorAll('[data-request]')).toHaveLength(0));
  });
});
