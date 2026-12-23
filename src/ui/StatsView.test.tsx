// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sample } from '../core/stats/test-data';
import { DB_NAME, closeDatabase } from '../storage/db';
import { listMatches } from '../storage/matches';
import { loadStats } from '../storage/stats';
import { readFileSync } from 'node:fs';
import { DvwError } from '../import/datavolley/rotations';
import { App } from './App';

// Reading a real PDF needs pdf.js and a Web Worker, which jsdom does not have: the PDF reader is replaced by the output of the
// real parser for the demo scoresheet (the counting and the screen are the real ones).
vi.mock('../import/referto/rotations', async (importOriginal) => {
  const original = await importOriginal<typeof import('../import/referto/rotations')>();
  const { readFileSync: read } = await import('node:fs');
  const demo = JSON.parse(read(`${process.cwd()}/src/import/referto/fixtures/demo-melodic-spikers-hollywood-blockers.json`, 'utf8'));
  return {
    ...original,
    readRefertoPdf: async (f: File) => { if (f.name.startsWith('bad')) throw new DvwError('refertoFailed'); return demo; },
  };
});

// In the tests the SQLite engine is read from node_modules instead of being served by the bundler.
vi.mock('sql.js/dist/sql-wasm.wasm?url', () => ({ default: `${process.cwd()}/node_modules/sql.js/dist/sql-wasm.wasm` }));

beforeEach(() => { Object.defineProperty(navigator, 'language', { value: 'it-IT', configurable: true }); });
afterEach(async () => { cleanup(); await closeDatabase(); indexedDB.deleteDatabase(DB_NAME); });

const go = async (name: string) => {
  fireEvent.click(await screen.findByRole('button', { name }));
  // Navigation goes through the hash and sections other than wheel, teams and
  // lineups load lazily: wait until the section is current and loaded.
  await waitFor(() => expect(screen.getByRole('button', { name }).getAttribute('aria-current')).toBe('page'));
  await waitFor(() => expect(document.querySelector('[data-loading-section]')).toBeNull());
};
const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
const withDemo = async () => {
  render(<App />);
  await go('Squadre');
  fireEvent.click(screen.getByRole('button', { name: 'Nuova squadra' })); fireEvent.click(screen.getByRole('button', { name: 'Usa le squadre di esempio' }));
  await go('Dati');
};
const importFor = async (json: unknown) => {
  fireEvent.change(screen.getByLabelText('JSON, stringa o indirizzo'), { target: { value: JSON.stringify(json) } });
  fireEvent.click(screen.getByRole('button', { name: 'Leggi' }));
  await waitFor(() => expect(document.querySelector('[data-view="import-preview"]')).toBeTruthy());
};

describe('statistics section', () => {
  it('with no data says so, invents nothing and keeps the estimate empty', async () => {
    await withDemo();
    expect(await screen.findByText(/non invento statistiche/)).toBeTruthy();
    // the estimate of the starts is in the tactics path, not in a tab of Data
    expect(screen.queryByRole('tab', { name: 'Stima' })).toBeNull();
  });

  it('shows what was read for checking, warns when the names differ, and stores only after confirmation', async () => {
    await withDemo();
    await importFor(sample('Altra Squadra', 0.62, 0.4));
    expect(screen.getByText(/I nomi sono diversi/)).toBeTruthy();
    expect(screen.getByText(/Nel file: "Altra Squadra"/)).toBeTruthy();
    expect((await loadStats())).toEqual({});
    fireEvent.click(screen.getByRole('button', { name: /Usa questi dati per Hollywood Blockers/ }));
    await waitFor(async () => expect(Object.keys(await loadStats())).toHaveLength(1));
  });

  it('refuses unreadable data with the reason, and does not store it', async () => {
    await withDemo();
    fireEvent.change(screen.getByLabelText('JSON, stringa o indirizzo'), { target: { value: JSON.stringify({ ...sample('X', 0.6, 0.4), version: 3 }) } });
    fireEvent.click(screen.getByRole('button', { name: 'Leggi' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/versione sconosciuta/));
    expect(await loadStats()).toEqual({});
  });

  it('keeps the data of both teams, also after a restart', async () => {
    await withDemo();
    await importFor(sample('Hollywood Blockers', 0.62, 0.4, 25));
    fireEvent.click(screen.getByRole('button', { name: /Usa questi dati/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Squadra avversaria' }));
    await importFor(sample('Melodic Spikers', 0.58, 0.38, 25));
    fireEvent.click(screen.getByRole('button', { name: /Usa questi dati/ }));
    await waitFor(async () => expect(await listMatches()).toHaveLength(2));
    cleanup(); await closeDatabase();
    render(<App />);
    await go('Dati');
    expect(Object.keys(await loadStats())).toHaveLength(2);
  });

  it('takes counts typed by hand and refuses won above played', async () => {
    await withDemo();
    const fill = (won: number) => { for (const p of [1, 2, 3, 4, 5, 6]) { fireEvent.change(screen.getByLabelText(`P${p} Battuta: scambi giocati`), { target: { value: '10' } }); fireEvent.change(screen.getByLabelText(`P${p} Battuta: vinti`), { target: { value: String(won) } }); fireEvent.change(screen.getByLabelText(`P${p} Ricezione: scambi giocati`), { target: { value: '12' } }); fireEvent.change(screen.getByLabelText(`P${p} Ricezione: vinti`), { target: { value: '7' } }); } };
    fill(11);
    fireEvent.click(screen.getByRole('button', { name: 'Salva i dati inseriti' }));
    expect(screen.getByRole('alert').textContent).toMatch(/non oltre i giocati/);
    expect(document.querySelector('[data-manual-saved]')).toBeNull();
    fill(4);
    fireEvent.click(screen.getByRole('button', { name: 'Salva i dati inseriti' }));
    await waitFor(async () => { const s = await loadStats(); expect(Object.values(s)[0]?.origin).toBe('manual'); });
    // the emptied form says that the counts were archived and where they are, and the table of the teams reads the archive again
    expect(document.querySelector('[data-manual-saved]')!.textContent).toMatch(/Archiviato per Hollywood Blockers.*scheda Partite.*"non indicato"/);
    await waitFor(() => expect([...document.querySelectorAll('[data-view="stats-import"] [data-team-row]')].some((r) => /Hollywood Blockers.*non indicato/.test(r.textContent ?? ''))).toBe(true));
    // typing again takes the message away
    fireEvent.change(screen.getByLabelText('P1 Battuta: vinti'), { target: { value: '3' } });
    expect(document.querySelector('[data-manual-saved]')).toBeNull();
  });

  it('imports from the files with the same loader as the tactics, and lists the teams read', async () => {
    await withDemo();
    const card = document.querySelector('[data-view="stats-import"]') as HTMLElement;
    expect(card.textContent).toContain('Carica dati');
    const bytes = new Uint8Array(readFileSync(`${process.cwd()}/src/import/datavolley/fixtures/demo-hollywood-blockers-melodic-spikers.dvw`));
    const file = new File([bytes as BlobPart], 'demo.dvw');
    Object.defineProperty(file, 'arrayBuffer', { value: async () => bytes.buffer });
    fireEvent.change(card.querySelector('[data-advisor-stats-import]') as HTMLInputElement, { target: { files: [file] } });
    await waitFor(async () => expect((await listMatches()).length).toBeGreaterThan(0));
    await waitFor(() => expect([...card.querySelectorAll('[data-team-row]')].some((r) => /Hollywood/i.test(r.textContent ?? ''))).toBe(true));
    // the line of the file says the day and the rallies read; the teams were already chosen by the coach, so nothing says "from the file"
    await waitFor(() => expect(card.textContent).toMatch(/dati importati \(Melodic Spikers, Hollywood Blockers; 2024-11-03, 151 scambi\)/));
    expect(card.querySelector('[data-team-data-picked-note]')).toBeNull();
  });

  it('with no team chosen the import fills the two places and says so, until the coach picks', async () => {
    render(<App />);
    await go('Dati');
    // with no team at all, typing by hand points to the Teams section instead of a table that is not there
    expect(document.querySelector('[data-stats-pick-team]')!.textContent).toMatch(/Non c'è ancora nessuna squadra/);
    const card = document.querySelector('[data-view="stats-import"]') as HTMLElement;
    const bytes = new Uint8Array(readFileSync(`${process.cwd()}/src/import/datavolley/fixtures/demo-hollywood-blockers-melodic-spikers.dvw`));
    const file = new File([bytes as BlobPart], 'demo.dvw');
    Object.defineProperty(file, 'arrayBuffer', { value: async () => bytes.buffer });
    fireEvent.change(card.querySelector('[data-advisor-stats-import]') as HTMLInputElement, { target: { files: [file] } });
    await waitFor(() => expect(card.querySelector('[data-team-data-picked-note]')?.textContent).toMatch(/Scelta fatta dal file/));
    expect(card.querySelector('[data-team-data-picked]')!.textContent).toMatch(/Mia squadra: Melodic Spikers.*Avversaria: Hollywood Blockers/);
    // now there are teams: the sentence points at the table above
    expect(document.querySelector('[data-stats-pick-team]')).toBeNull();
    fireEvent.click(card.querySelector('[data-team-own]:not(:checked)')!);
    expect(card.querySelector('[data-team-data-picked-note]')).toBeNull();
  });

  it('from the manual counts with no team, the link opens the Teams section', async () => {
    render(<App />);
    await go('Dati');
    fireEvent.click(within(document.querySelector('[data-stats-pick-team]') as HTMLElement).getByRole('button', { name: 'Vai a Squadre' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Squadre' }).getAttribute('aria-current')).toBe('page'));
  });

  it('shows the introduction only on the import tab, and the matches first on their tab', async () => {
    await withDemo();
    expect(screen.getByRole('heading', { name: 'Dati (facoltativi)' })).toBeTruthy();
    tab('Partite');
    expect(screen.queryByRole('heading', { name: 'Dati (facoltativi)' })).toBeNull();
    expect(document.querySelector('.card h2')!.textContent).toBe('Partite archiviate');
  });
});

describe('archive of matches', () => {
  const clickUse = () => fireEvent.click(screen.getByRole('button', { name: /Usa questi dati/ }));

  it('sums the matches of a team, limits the sum to the latest ones, and keeps the sample in view', async () => {
    await withDemo();
    let archived = 0;
    for (const [d, n] of [['2026-01-10', 10], ['2026-02-10', 20], ['2026-03-10', 40]] as const) {
      await importFor({ ...sample('Hollywood Blockers', 0.62, 0.4, n), period: { from: d, to: d } });
      clickUse();
      archived += 1;
      // The status line stays from the previous import, so wait for the archive itself.
      await waitFor(async () => expect(await listMatches()).toHaveLength(archived));
    }
    fireEvent.change(screen.getByLabelText('Partite considerate nel calcolo'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Partite considerate nel calcolo'), { target: { value: '' } });
    tab('Partite');
    expect(document.querySelector('[data-view="history"]')?.textContent).toContain('2026-03-10');
    expect(document.querySelectorAll('[data-view="history"] tbody tr')).toHaveLength(6);
  });

  it('deletes one archived match', async () => {
    await withDemo();
    await importFor({ ...sample('Hollywood Blockers', 0.62, 0.4, 10), period: { from: '2026-01-10', to: '2026-01-10' } });
    clickUse();
    await waitFor(async () => expect(await listMatches()).toHaveLength(1));
    await waitFor(() => expect(document.querySelectorAll('[data-view="stats-import"] [data-team-row]')).toHaveLength(1));
    tab('Partite');
    // the button of the row asks first, in the row: one tap deletes nothing, and "Annulla" goes back
    fireEvent.click(screen.getByRole('button', { name: 'Elimina la partita Hollywood Blockers del 2026-01-10' }));
    const ask = document.querySelector('[data-arch-ask]') as HTMLElement;
    expect(ask.getAttribute('role')).toBe('alert');
    expect(ask.querySelector('button.danger')!.textContent).toBe('Sì, elimina 1 partita');
    fireEvent.click(within(ask).getByRole('button', { name: 'Annulla' }));
    expect(document.querySelector('[data-arch-ask]')).toBeNull();
    expect(await listMatches()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Elimina la partita Hollywood Blockers del 2026-01-10' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sì, elimina 1 partita' }));
    await waitFor(async () => expect(await listMatches()).toHaveLength(0));
    expect(await loadStats()).toEqual({});
    // the table of the teams with data, on the other tab, reads the archive again: the team with no match left is gone
    tab('Importa');
    await waitFor(() => expect(document.querySelectorAll('[data-view="stats-import"] [data-team-row]')).toHaveLength(0));
  });

  it('deletes the selected matches, or all of them, only after a confirmation', async () => {
    await withDemo();
    for (const [d, n] of [['2026-01-10', 10], ['2026-02-10', 20], ['2026-03-10', 40]] as const) {
      const before = (await listMatches()).length;
      await importFor({ ...sample('Hollywood Blockers', 0.62, 0.4, n), period: { from: d, to: d } });
      clickUse();
      await waitFor(async () => expect(await listMatches()).toHaveLength(before + 1));
    }
    tab('Partite');
    await waitFor(() => expect(document.querySelectorAll('[data-arch-select]')).toHaveLength(3));
    // on a phone each row is a card: every value carries the name of its column
    const cells = [...document.querySelector('[data-table="archive"] tbody tr')!.querySelectorAll('td[data-label]')];
    expect(cells.map((c) => c.getAttribute('data-label'))).toEqual(['Squadra nel file', 'Avversaria', 'Campionato', 'Fonte', 'Scambi', 'Squadra di MatchUp']);
    // undoing a name match is not called "Elimina", the word of the buttons that delete a match
    expect([...document.querySelectorAll('[data-name-unmatch]')].map((b) => b.textContent)).toContain('Togli associazione');
    const del = () => document.querySelector('[data-arch-delete-chosen]') as HTMLButtonElement;
    expect(del().disabled).toBe(true);
    fireEvent.click(screen.getByLabelText('Seleziona la partita Hollywood Blockers del 2026-01-10'));
    fireEvent.click(screen.getByLabelText('Seleziona la partita Hollywood Blockers del 2026-02-10'));
    fireEvent.click(del());
    expect(screen.getByRole('alert').textContent).toMatch(/Eliminare 2 partite/);
    // nothing is gone before the confirmation
    expect(await listMatches()).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Sì, elimina 2 partite' }));
    await waitFor(async () => expect(await listMatches()).toHaveLength(1));
    fireEvent.click(screen.getByLabelText('Seleziona tutte le partite trovate'));
    fireEvent.click(del());
    fireEvent.click(screen.getByRole('button', { name: 'Sì, elimina 1 partita' }));
    await waitFor(async () => expect(await listMatches()).toHaveLength(0));
  });

  it('lists the teams with data and opens the card of a team, and never offers the same team on both sides', async () => {
    await withDemo();
    await importFor({ ...sample('Hollywood Blockers', 0.62, 0.4, 10), period: { from: '2026-01-10', to: '2026-01-10' } });
    clickUse();
    await waitFor(async () => expect(await listMatches()).toHaveLength(1));
    // the teams with data and their cards are in the Teams section, not in Data
    expect(screen.queryByRole('tab', { name: 'Squadre' })).toBeNull();
    await go('Squadre');
    // one table with every team; the row of a team with data opens its editor and its data card
    const row = await waitFor(() => { const r = [...document.querySelectorAll('[data-team-row]')].find((x) => /Hollywood/.test(x.textContent ?? '')); expect(r).toBeTruthy(); return r!; });
    expect(document.querySelectorAll('[data-team-row]').length).toBeGreaterThan(1);
    // who plays against whom, as in the tactics: one team per column, never the same in both
    // (the example teams make Hollywood my team)
    expect((row.querySelector('[data-team-own]') as HTMLInputElement).checked).toBe(true);
    fireEvent.click(row.querySelector('[data-team-opp]')!);
    expect((row.querySelector('[data-team-opp]') as HTMLInputElement).checked).toBe(true);
    expect((row.querySelector('[data-team-own]') as HTMLInputElement).checked).toBe(false);
    fireEvent.click(row.querySelector('[data-team-own]')!);
    expect((row.querySelector('[data-team-own]') as HTMLInputElement).checked).toBe(true);
    expect((row.querySelector('[data-team-opp]') as HTMLInputElement).checked).toBe(false);
    fireEvent.click(row.querySelector('[data-team-card-open]')!);
    await waitFor(() => expect(document.querySelector('[data-team-editor]')).toBeTruthy());
    await waitFor(() => expect(document.querySelector('[data-team-card]')).toBeTruthy());
    // a new team takes the place of the table, and needs only its name
    fireEvent.click(screen.getByRole('button', { name: 'Nuova squadra' }));
    expect(document.querySelector('[data-team-row]')).toBeNull();
    expect(document.querySelectorAll('[data-team-new-panel] table.roster tbody tr')).toHaveLength(7);
    const create = document.querySelector('[data-team-create]') as HTMLButtonElement;
    expect(create.disabled).toBe(true);
    fireEvent.change(within(document.querySelector('[data-team-new-panel]') as HTMLElement).getByLabelText('Nome della squadra'), { target: { value: 'Nuova Prova' } });
    fireEvent.click(create);
    // on the first row until the table is sorted by hand, with a generic roster of roles only
    await waitFor(() => expect(document.querySelector('[data-team-row]')!.textContent).toMatch(/Nuova Prova/));
    expect(document.querySelectorAll('[data-team-editor] table.roster tbody tr')).toHaveLength(7);
    // the place of the opponent was empty: the new team took it by itself, and it is the opponent on the wheel too, with a lineup made from its roster
    const fresh = document.querySelector('[data-team-row]')!;
    expect((fresh.querySelector('[data-team-opp]') as HTMLInputElement).checked).toBe(true);
    expect((row.querySelector('[data-team-own]') as HTMLInputElement).checked).toBe(true);
    fireEvent.click(document.querySelector('[data-nav="wheel"]')!);
    await waitFor(() => expect(document.querySelector('[data-wheel-who="outer"]')?.textContent).toMatch(/Nuova Prova/));
    // the labels take the names of the teams chosen
    expect(screen.getByLabelText('Partenza Nuova Prova')).toBeTruthy();
    expect(screen.getByLabelText('Partenza Hollywood Blockers')).toBeTruthy();
    await go('Moduli di gioco');
    await waitFor(() => expect(document.querySelector('[data-system-sequence]')?.textContent).toMatch(/Nuova Prova: 5-1, PSC/));
    // start again: the choice goes, the teams stay
    await go('Squadre');
    fireEvent.click(document.querySelector('[data-reset-all]')!);
    fireEvent.click(document.querySelector('[data-reset-all-yes]')!);
    await waitFor(() => expect(document.querySelector('[data-team-own]:checked, [data-team-opp]:checked')).toBeNull());
    expect([...document.querySelectorAll('[data-team-row]')].some((x) => /Nuova Prova/.test(x.textContent ?? ''))).toBe(true);
    // the same button under the wheel, there only when a team or a request can be removed: it asks first (in red), then the wheel goes back to its first start
    fireEvent.click(document.querySelector('[data-nav="wheel"]')!);
    fireEvent.click(await waitFor(() => document.querySelector('[data-turn="forward"]')!));
    expect(document.querySelector('[data-reset-all]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Squadre' }));
    fireEvent.click(await waitFor(() => document.querySelector('[data-team-row] [data-team-own]')!));
    fireEvent.click(document.querySelector('[data-nav="wheel"]')!);
    await waitFor(() => expect(document.querySelector('[data-reset-all]')).toBeTruthy());
    fireEvent.click(document.querySelector('[data-reset-all]')!);
    expect(document.querySelector('[data-reset-all-ask]')!.textContent).toMatch(/partite importate restano/);
    expect(document.querySelector('[data-reset-all-yes]')!.className).toBe('danger');
    fireEvent.click(document.querySelector('[data-reset-all-yes]')!);
    await waitFor(() => expect(document.querySelector('[data-reset-all-ask]')).toBeNull());
    expect(document.querySelector('[data-wheel-who]')).toBeNull();
  });

  it('filters, sorts and pages the archive', async () => {
    await withDemo();
    for (let k = 1; k <= 12; k++) {
      const d = `2026-01-${String(k).padStart(2, '0')}`;
      await importFor({ ...sample(k % 2 ? 'Hollywood Blockers' : 'Melodic Spikers', 0.62, 0.4, 10 + k), period: { from: d, to: d } });
      clickUse();
      await waitFor(async () => expect(await listMatches()).toHaveLength(k));
    }
    tab('Partite');
    // five rows a page, the newest first
    await waitFor(() => expect(document.querySelectorAll('[data-view="archive"] [data-arch-select]')).toHaveLength(5));
    expect(document.querySelector('[data-view="archive"] tbody th')!.textContent).toBe('2026-01-12');
    fireEvent.click(document.querySelector('[data-view="archive"] [data-page="next"]')!);
    fireEvent.click(document.querySelector('[data-view="archive"] [data-page="next"]')!);
    expect(document.querySelectorAll('[data-view="archive"] [data-arch-select]')).toHaveLength(2);
    fireEvent.click(document.querySelector('[data-view="archive"] [data-sort="date"]')!);
    expect(document.querySelector('[data-view="archive"] tbody th')!.textContent).toBe('2026-01-01');
    fireEvent.change(document.querySelector('[data-view="archive"] [data-table-filter]')!, { target: { value: 'melodic' } });
    expect(document.querySelectorAll('[data-view="archive"] [data-arch-select]')).toHaveLength(5);
  });

  it('forgets the match of a name with a team when no match of that name is left', async () => {
    await withDemo();
    await importFor({ ...sample('Hollywood Blockers', 0.62, 0.4, 10), period: { from: '2026-01-10', to: '2026-01-10' } });
    clickUse();
    await waitFor(async () => expect(await listMatches()).toHaveLength(1));
    const { matchName, loadAliases } = await import('../storage/matches');
    await matchName('Hollywood Blockers', 'demo-hollywood-blockers');
    tab('Partite');
    fireEvent.click(await screen.findByRole('button', { name: 'Elimina la partita Hollywood Blockers del 2026-01-10' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sì, elimina 1 partita' }));
    await waitFor(async () => expect(await listMatches()).toHaveLength(0));
    await waitFor(async () => expect(Object.keys(await loadAliases())).not.toContain('hollywood blockers'));
  });
});
