// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { newProfile, type DecisionRecord } from '../core/coach/coach';
import { loadCoach, saveHistory, saveProfiles } from '../storage/coach';
import { DB_NAME, closeDatabase } from '../storage/db';
import { makeRecord, saveMatch } from '../storage/matches';
import { sample } from '../core/stats/test-data';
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

const record = (i: number): DecisionRecord => ({
  id: `r${i}`, profileId: 'p1', date: `2026-02-0${i}T10:00:00.000Z`, ownTeamId: 'a', ownTeamName: 'Squadra A', oppTeamId: 'b', oppTeamName: 'Squadra B', ownLineupId: '', oppLineupId: '',
  intents: [], statsAvailable: { own: false, opp: false }, criterion: 'tactics', weights: { tactics: 1, stats: 1 },
  proposals: [
    { ra0: 0, aServesFirst: true, tactical: 90, statWin: 0.4, shown: 1, allowed: true },
    { ra0: 1, aServesFirst: true, tactical: 40, statWin: 0.7, shown: 0, allowed: true },
  ],
  recommended: { ra0: 0, aServesFirst: true }, chosen: { ra0: 0, aServesFirst: true }, discarded: [{ ra0: 1, aServesFirst: true }],
  reason: `motivo ${i}`, used: null, outcome: 'unknown', engineVersion: { coach: 'coach/1', stats: 'ovs-9afb5997/1' },
});
const seed = async (): Promise<void> => {
  await saveProfiles([newProfile('p1', 'Mister')]);
  await saveHistory([1, 2, 3, 4].map(record));
};
const habitRow = (id: string): HTMLElement => document.querySelector(`tr[data-habit="${id}"]`) as HTMLElement;
const share = (id: string): string => habitRow(id).querySelectorAll('td')[0]!.textContent ?? '';

describe('history and profile', () => {
  it('when empty says what is needed to record a choice and opens the Criteria of Tactics', async () => {
    render(<App />);
    await go('Storico');
    expect((await screen.findByText(/Nessuna scelta registrata/)).textContent).toMatch(/serve almeno una richiesta o i dati delle due squadre/);
    fireEvent.click(screen.getByRole('button', { name: 'Apri i Criteri di Tattica' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Tattica' }).getAttribute('aria-current')).toBe('page'));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Criteri' }).getAttribute('aria-selected')).toBe('true'));
  });
  it('starts empty and says so, with one profile', async () => {
    render(<App />);
    await go('Storico');
    expect(await screen.findByText(/Nessuna scelta registrata/)).toBeTruthy();
    expect(screen.getByText(/Servono almeno 3 scelte confrontabili/)).toBeTruthy();
    expect(habitRow('followsTactics').textContent).toContain('nessun caso');
  });

  it('lists the saved choices and counts the habits from them, labelled as inferred and not as effectiveness', async () => {
    await seed();
    render(<App />);
    await go('Storico');
    await waitFor(() => expect(document.querySelectorAll('[data-decision]').length).toBe(4));
    expect(share('followsTactics')).toBe('100%');
    expect(share('followsData')).toBe('0%');
    expect(screen.getByText(/non entra nel calcolo/)).toBeTruthy();
    expect(screen.getAllByText(/motivo \d/).length).toBe(4);
  });

  it('keeps what was recommended apart from what was chosen and what was really used', async () => {
    await seed();
    render(<App />);
    await go('Storico');
    const item = await waitFor(() => { const e = document.querySelector('[data-decision="r1"]'); if (!e) throw Error('no'); return e as HTMLElement; });
    expect(within(item).getByText('Prima secondo il criterio')).toBeTruthy();
    expect(within(item).getByText('Scelta')).toBeTruthy();
    fireEvent.change(within(item).getByLabelText('Effettivamente usata'), { target: { value: '3-false' } });
    await waitFor(async () => expect((await loadCoach()).history.find((d) => d.id === 'r1')!.used).toEqual({ ra0: 3, aServesFirst: false }));
    const saved = (await loadCoach()).history.find((d) => d.id === 'r1')!;
    expect(saved.chosen).toEqual({ ra0: 0, aServesFirst: true });
    expect(saved.recommended).toEqual({ ra0: 0, aServesFirst: true });
  });

  it('the result is a note: changing it does not change the habits', async () => {
    await seed();
    render(<App />);
    await go('Storico');
    const item = await waitFor(() => { const e = document.querySelector('[data-decision="r1"]'); if (!e) throw Error('no'); return e as HTMLElement; });
    const before = habitRow('followsTactics').textContent;
    fireEvent.change(within(item).getByLabelText('Esito'), { target: { value: 'lost' } });
    await waitFor(async () => expect((await loadCoach()).history.find((d) => d.id === 'r1')!.outcome).toBe('lost'));
    expect(habitRow('followsTactics').textContent).toBe(before);
  });

  it('deletes one choice only at the second tap, and "Annulla" keeps it', async () => {
    await seed();
    render(<App />);
    await go('Storico');
    await waitFor(() => expect(document.querySelectorAll('[data-decision]').length).toBe(4));
    fireEvent.click(document.querySelector('[data-decision-delete]')!);
    expect(document.querySelectorAll('[data-decision]').length).toBe(4); // not yet
    const yes = document.querySelector('[data-decision-delete-confirm]') as HTMLElement;
    expect(yes.className).toBe('danger');
    expect(yes.textContent).toBe('Conferma: elimina questa scelta');
    fireEvent.click(yes.nextElementSibling!); // Annulla
    expect(document.querySelector('[data-decision-delete-confirm]')).toBeNull();
    expect(document.querySelectorAll('[data-decision-delete]').length).toBe(4);
    fireEvent.click(document.querySelector('[data-decision-delete]')!);
    fireEvent.click(document.querySelector('[data-decision-delete-confirm]')!);
    await waitFor(() => expect(document.querySelectorAll('[data-decision]').length).toBe(3));
    await waitFor(async () => expect((await loadCoach()).history).toHaveLength(3));
  });

  it('resets the learning without deleting the history, and can delete the history after a confirmation', async () => {
    await seed();
    render(<App />);
    await go('Storico');
    await waitFor(() => expect(document.querySelectorAll('[data-decision]').length).toBe(4));
    fireEvent.click(screen.getByRole('tab', { name: 'Preferenze' }));
    fireEvent.click(screen.getByRole('button', { name: "Azzera l'apprendimento" }));
    await waitFor(() => expect(habitRow('followsTactics').textContent).toContain('nessun caso'));
    expect(document.querySelectorAll('[data-decision]').length).toBe(4);
    fireEvent.click(screen.getByRole('tab', { name: 'Scelte e profilo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancella lo storico del profilo' }));
    expect(document.querySelectorAll('[data-decision]').length).toBe(4); // not yet
    fireEvent.click(screen.getByRole('button', { name: 'Conferma: cancella tutto lo storico' }));
    await waitFor(() => expect(document.querySelectorAll('[data-decision]').length).toBe(0));
    await waitFor(async () => expect((await loadCoach()).history).toEqual([]));
  });

  it('a correction of an inferred habit is kept apart from the counted share', async () => {
    await seed();
    render(<App />);
    await go('Storico');
    await waitFor(() => expect(document.querySelectorAll('[data-decision]').length).toBe(4));
    fireEvent.change(screen.getByLabelText(/Correzione: La partenza scelta è la prima secondo le mie richieste/), { target: { value: '0.25' } });
    await waitFor(async () => expect((await loadCoach()).profiles[0]!.overrides).toEqual({ followsTactics: 0.25 }));
    expect(share('followsTactics')).toBe('100%'); // the count is unchanged
  });

  it('has several local profiles, each with its own history', async () => {
    await seed();
    render(<App />);
    await go('Storico');
    await waitFor(() => expect(document.querySelectorAll('[data-decision]').length).toBe(4));
    fireEvent.change(screen.getByLabelText('Nome del nuovo profilo'), { target: { value: 'Secondo' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi profilo' }));
    await waitFor(() => expect(document.querySelectorAll('[data-decision]').length).toBe(0));
    expect((await loadCoach()).history.length).toBe(4);
  });

  it('exports profiles and history as a versioned JSON', async () => {
    await seed();
    let blob: Blob | null = null;
    const create = URL.createObjectURL;
    URL.createObjectURL = (b: Blob | MediaSource) => { blob = b as Blob; return 'blob:x'; };
    try {
      render(<App />);
      await go('Storico');
      await waitFor(() => expect(document.querySelectorAll('[data-decision]').length).toBe(4));
      fireEvent.click(screen.getByRole('button', { name: 'Esporta profili e storico (JSON)' }));
      expect(blob).toBeTruthy();
      const text = await new Promise<string>((resolve) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.readAsText(blob!); });
      const json = JSON.parse(text) as { format: string; version: number; history: unknown[] };
      expect(json.format).toBe('matchup-coach-history');
      expect(json.version).toBe(1);
      expect(json.history.length).toBe(4);
    } finally { URL.createObjectURL = create; }
  });
});

describe('recording a choice and the personal criterion', () => {
  const addStructure = (): void => {
    tab('Richieste');
    fireEvent.click(document.querySelector('[data-new-request]')!);
    fireEvent.click(document.querySelector('[data-request-kind="structure"]')!);
    fireEvent.change(screen.getByLabelText('La mia struttura'), { target: { value: 'ATT3' } });
    fireEvent.change(screen.getByLabelText('La loro struttura'), { target: { value: 'ATT2' } });
    fireEvent.click(document.querySelector('[data-block-next]')!);
    fireEvent.change(screen.getByLabelText('Quando vale'), { target: { value: 'first' } });
    fireEvent.change(screen.getByLabelText('Quante fasi'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi la richiesta' }));
  };
  const withDemoAndRequest = async (): Promise<void> => {
    render(<App />);
    await go('Squadre');
    fireEvent.click(screen.getByRole('button', { name: 'Nuova squadra' })); fireEvent.click(screen.getByRole('button', { name: 'Usa le squadre di esempio' }));
    await go('Tattica');
    addStructure();
    tab('Criteri');
    fireEvent.click(screen.getByRole('button', { name: 'Secondo le mie richieste' }));
  };

  it('saves the proposals, the recommended and the chosen start, the reason and the engine version', async () => {
    await withDemoAndRequest();
    // nothing can be saved before a start is tapped
    expect(screen.queryByRole('button', { name: 'Salva nello storico' })).toBeNull();
    fireEvent.click(document.querySelector('table[data-table="criteria"] tbody tr th button')!);
    fireEvent.change(screen.getByLabelText('Motivo della scelta (facoltativo)'), { target: { value: 'per il muro' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salva nello storico' }));
    expect(await screen.findByText(/Scelta registrata nello storico di/)).toBeTruthy();
    await waitFor(async () => expect((await loadCoach()).history.length).toBe(1));
    const d = (await loadCoach()).history[0]!;
    expect(d.reason).toBe('per il muro');
    expect(d.proposals.length).toBe(12);
    expect(d.recommended).toEqual({ ra0: d.proposals[0]!.ra0, aServesFirst: d.proposals[0]!.aServesFirst });
    expect(d.engineVersion.coach).toBe('coach/1');
    expect(d.intents.length).toBe(1);
    expect(d.statsAvailable).toEqual({ own: false, opp: false });
    expect(d.used).toBeNull();
    expect(d.ownTeamName).toBe('Hollywood Blockers');
  });

  it('the personal criterion is unavailable until there are weights, and then explains where they come from', async () => {
    await withDemoAndRequest();
    fireEvent.click(screen.getByRole('button', { name: 'Personale' }));
    expect(screen.getByText(/Il criterio personale non è ancora disponibile/)).toBeTruthy();
    await go('Storico');
    fireEvent.change(screen.getByLabelText('Peso delle mie richieste'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('Peso dei dati'), { target: { value: '0' } });
    await go('Tattica');
    tab('Criteri');
    fireEvent.click(screen.getByRole('button', { name: 'Personale' }));
    await waitFor(() => expect(document.querySelector('table[data-table="criteria"]')).toBeTruthy());
    fireEvent.click(document.querySelector('table[data-table="criteria"] tbody tr th button')!);
    expect(screen.getByText(/Ordine personale: le tue richieste pesano il 100%/)).toBeTruthy();
    expect(screen.getByText(/dichiarato da te/)).toBeTruthy();
  });

  it('with the personalisation off there is no personal criterion', async () => {
    await withDemoAndRequest();
    await go('Storico');
    fireEvent.click(screen.getByLabelText('Usa le mie preferenze per proporre un ordine personale'));
    await go('Tattica');
    tab('Criteri');
    expect(screen.queryByRole('button', { name: 'Personale' })).toBeNull();
  });

  it('has two tabs: the history of the choices and the profile (the default), and the preferences', async () => {
    await seed();
    render(<App />);
    await go('Storico');
    const history = screen.getByRole('tab', { name: 'Scelte e profilo' });
    const prefs = screen.getByRole('tab', { name: 'Preferenze' });
    expect(history.getAttribute('aria-selected')).toBe('true');
    expect(prefs.getAttribute('aria-selected')).toBe('false');
    const panel = (id: string) => document.getElementById(id) as HTMLElement;
    expect(panel('hv-history-panel').hidden).toBe(false);
    expect(panel('hv-history-panel').querySelector('[data-view="coach-profile"]')).toBeTruthy();
    expect(panel('hv-history-panel').querySelector('[data-view="coach-history"]')).toBeTruthy();
    expect(panel('hv-prefs-panel').hidden).toBe(true);
    fireEvent.click(prefs);
    expect(panel('hv-prefs-panel').hidden).toBe(false);
    expect(panel('hv-prefs-panel').querySelector('[data-view="coach-prefs"]')).toBeTruthy();
    expect(panel('hv-history-panel').hidden).toBe(true);
    // on a phone each habit is a card: every value carries the name of its column
    const cells = [...document.querySelector('[data-table="habits"] tbody tr')!.querySelectorAll('td')];
    expect(cells.map((c) => c.getAttribute('data-label'))).toEqual(['Quota', 'Casi', 'Affidabilità', 'Correzione']);
  });

  it('points out a set of today\'s match whose match was imported later, without merging it', async () => {
    await saveProfiles([newProfile('p1', 'Coach')]);
    await saveHistory([{ ...record(1), criterion: 'today', date: '2026-02-01T00:00:01.000Z', reason: 'Partita di oggi, set 1: 25-20.' }]);
    await saveMatch(makeRecord('a', sample('Squadra A', 0.6, 0.4, 10), 'dvw', { playedOn: '2026-02-01', opponentName: 'Squadra B' }));
    render(<App />);
    await go('Storico');
    await waitFor(() => expect(document.querySelector('[data-decision-imported]')).toBeTruthy());
    expect(document.querySelector('[data-decision-imported]')!.textContent).toMatch(/Data Volley/);
    expect(screen.getByText(/partita di oggi \(set registrato in panchina\)/)).toBeTruthy();
  });
});
