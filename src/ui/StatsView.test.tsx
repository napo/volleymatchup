// @vitest-environment jsdom
// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sample } from '../core/stats/test-data';
import { DB_NAME, closeDatabase } from '../storage/db';
import { listMatches } from '../storage/matches';
import { loadStats } from '../storage/stats';
import { readFileSync } from 'node:fs';
import { zip } from '../exchange/test-zip';
import { buildDb } from '../import/tiebreak/synthetic-db';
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
  fireEvent.click(screen.getByRole('button', { name: 'Carica squadre dimostrative' }));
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
    expect(screen.getByText(/non invento statistiche/)).toBeTruthy();
    tab('Stima');
    expect(screen.getByText(/Non ci sono dati sufficienti/)).toBeTruthy();
    expect(document.querySelector('[data-view="estimate"] table')).toBeNull();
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

  it('estimates the 12 starts when both teams have data, as an estimate with reliability, and the data persist', async () => {
    await withDemo();
    await importFor(sample('Hollywood Blockers', 0.62, 0.4, 25));
    fireEvent.click(screen.getByRole('button', { name: /Usa questi dati/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Squadra avversaria' }));
    await importFor(sample('Melodic Spikers', 0.58, 0.38, 25));
    fireEvent.click(screen.getByRole('button', { name: /Usa questi dati/ }));
    tab('Stima');
    const rows = [...document.querySelectorAll('[data-view="estimate"] tbody tr')];
    expect(rows).toHaveLength(12);
    expect(rows[0]!.textContent).toMatch(/alta/);
    expect(screen.getByText(/non una certezza/)).toBeTruthy();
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
    fill(4);
    fireEvent.click(screen.getByRole('button', { name: 'Salva i dati inseriti' }));
    await waitFor(async () => { const s = await loadStats(); expect(Object.values(s)[0]?.origin).toBe('manual'); });
    expect(screen.getByText(/Inseriti a mano/)).toBeTruthy();
  });

  it('opens a Referto Volley .zrv, lets you pick which team of the archive, shows what was left out, and refuses a wrong file', async () => {
    await withDemo();
    const HEAD = 'gara_id;set;rally;vinto_da;fase;P_squadra;P_avversaria;ricostruzione_affidabile';
    const rows = ['m1;1;1;squadra;BP;1;4;si', 'm1;1;2;avversaria;CP;1;4;si', 'm1;1;3;squadra;CP;6;3;no'];
    const csv = new TextEncoder().encode([HEAD, ...rows].join('\r\n'));
    // stored zip with one entry, csv/rally.csv
    const name = new TextEncoder().encode('csv/rally.csv');
    const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint32(18, csv.length, true); lh.setUint32(22, csv.length, true); lh.setUint16(26, name.length, true);
    const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint32(20, csv.length, true); ch.setUint32(24, csv.length, true); ch.setUint16(28, name.length, true);
    const local = [...new Uint8Array(lh.buffer), ...name, ...csv];
    const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, 1, true); end.setUint16(10, 1, true); end.setUint32(12, 46 + name.length, true); end.setUint32(16, local.length, true);
    const zipBytes = new Uint8Array([...local, ...new Uint8Array(ch.buffer), ...name, ...new Uint8Array(end.buffer)]);
    const file = new File([zipBytes], 'gara.zrv');
    Object.defineProperty(file, 'arrayBuffer', { value: async () => zipBytes.buffer });
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [file] } });
    await waitFor(() => expect(document.querySelector('[data-view="import-preview"]')).toBeTruthy());
    expect(screen.getByText(/Importato da Referto Volley/)).toBeTruthy();
    expect(screen.getByText(/2 scambi, 1 set, 1 gare/)).toBeTruthy();
    expect(screen.getByText(/1 scambi esclusi dalla fonte/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Quale squadra dell'archivio"), { target: { value: 'other' } });
    await waitFor(() => expect(screen.getByText(/2 scambi, 1 set, 1 gare/)).toBeTruthy());
    const bad = new File([new Uint8Array([1, 2, 3])], 'x.zrv');
    Object.defineProperty(bad, 'arrayBuffer', { value: async () => new Uint8Array([1, 2, 3]).buffer });
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [bad] } });
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/non è un archivio/));
    expect(await loadStats()).toEqual({});
  });

  it('opens a Data Volley .dvw, proposes the team of the file that matches, lets you pick the other, checks the roster and refuses a wrong file', async () => {
    await withDemo();
    const bytes = new Uint8Array(readFileSync(`${process.cwd()}/src/import/datavolley/fixtures/demo-hollywood-blockers-melodic-spikers.dvw`));
    const file = new File([bytes as BlobPart], 'set1.dvw');
    Object.defineProperty(file, 'arrayBuffer', { value: async () => bytes.buffer });
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [file] } });
    await waitFor(() => expect(document.querySelector('[data-view="import-preview"]')).toBeTruthy());
    // Our team is Hollywood Blockers, the second team of the file ("away"): it is proposed.
    const pick = screen.getByLabelText('Quale squadra del file') as HTMLSelectElement;
    expect(pick.value).toBe('away');
    expect(screen.getByText(/Importato da Data Volley/)).toBeTruthy();
    expect(screen.getByText(/151 scambi, 3 set, 1 gare/)).toBeTruthy();
    expect(document.querySelector('[data-view="roster-check"]')).toBeTruthy();
    fireEvent.change(pick, { target: { value: 'home' } });
    await waitFor(() => expect(document.querySelector('[data-view="import-preview"]')?.textContent).toContain('Melodic Spikers'));
    const bad = new File([new Uint8Array([1, 2, 3])], 'x.dvw');
    Object.defineProperty(bad, 'arrayBuffer', { value: async () => new Uint8Array([1, 2, 3]).buffer });
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [bad] } });
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/non è uno scout Data Volley/));
    expect(await loadStats()).toEqual({});
  });

  it('opens a Tiebreak Tech .db, lets you pick the game and the team, and refuses a wrong file', async () => {
    await withDemo();
    const bytes = await buildDb();
    const file = new File([bytes as BlobPart], 'partite.db');
    Object.defineProperty(file, 'arrayBuffer', { value: async () => bytes.buffer });
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [file] } });
    await waitFor(() => expect(document.querySelector('[data-view="import-preview"]')).toBeTruthy(), { timeout: 5000 });
    expect(screen.getByText(/Importato da Tiebreak Tech/)).toBeTruthy();
    expect(screen.getByText(/4 scambi, 1 set, 1 gare/)).toBeTruthy();
    // The file holds two games: the user picks one. The second has no scouted rally and says so.
    const game = screen.getByLabelText('Quale partita del file') as HTMLSelectElement;
    expect(game.options).toHaveLength(2);
    fireEvent.change(game, { target: { value: '2' } });
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/non è un database Tiebreak/));
    fireEvent.change(game, { target: { value: '1' } });
    await waitFor(() => expect(document.querySelector('[data-view="import-preview"]')).toBeTruthy());
    const bad = new File([new Uint8Array([1, 2, 3])], 'x.db');
    Object.defineProperty(bad, 'arrayBuffer', { value: async () => new Uint8Array([1, 2, 3]).buffer });
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [bad] } });
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/non è un database Tiebreak/));
    expect(await loadStats()).toEqual({});
  });

  it('opens an Italian scoresheet PDF, asks who the setter is, counts the rallies and sends a file it cannot read to refertogara', async () => {
    await withDemo();
    const input = () => document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(screen.getByText(/vale per l'Italia/)).toBeTruthy();
    fireEvent.change(input(), { target: { files: [new File([new Uint8Array([1])], 'referto.pdf')] } });
    // Our team is Hollywood Blockers, the second team of the scoresheet; the scoresheet does not say who the setter is.
    const setter = (await screen.findByLabelText('Palleggiatore della squadra letta')) as HTMLSelectElement;
    expect((screen.getByLabelText('Quale squadra del file') as HTMLSelectElement).value).toBe('away');
    expect(document.querySelector('[data-view="import-preview"]')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(Array.from(setter.options).map((o) => o.value)).not.toContain('3'); // the libero of that team
    fireEvent.change(setter, { target: { value: '14' } });
    await waitFor(() => expect(document.querySelector('[data-view="import-preview"]')).toBeTruthy());
    expect(screen.getByText(/Importato da Referto di gara/)).toBeTruthy();
    expect(screen.getByText(/209 scambi, 5 set, 1 gare/)).toBeTruthy();
    // Changing the team asks again: the setter of the other team is another player.
    fireEvent.change(screen.getByLabelText('Quale squadra del file'), { target: { value: 'home' } });
    await waitFor(() => expect(document.querySelector('[data-view="import-preview"]')).toBeNull());
    expect((screen.getByLabelText('Palleggiatore della squadra letta') as HTMLSelectElement).value).toBe('');
    fireEvent.change(input(), { target: { files: [new File([new Uint8Array([1])], 'bad.pdf')] } });
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/Non riesco a leggere questo referto/));
    expect(screen.getByRole('link', { name: 'Prova con refertogara.volleyserve.it' }).getAttribute('href')).toBe('https://refertogara.volleyserve.it');
    expect(await loadStats()).toEqual({});
  });

  it('computes how uncertain the estimate of a start is, compared with the first in the table, and says what it does not cover', async () => {
    await withDemo();
    await importFor(sample('Hollywood Blockers', 0.62, 0.4, 6));
    fireEvent.click(screen.getByRole('button', { name: /Usa questi dati/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Squadra avversaria' }));
    await importFor(sample('Melodic Spikers', 0.58, 0.38, 6));
    fireEvent.click(screen.getByRole('button', { name: /Usa questi dati/ }));
    tab('Stima');
    fireEvent.change(screen.getByLabelText('Partenza avversaria'), { target: { value: '1' } });
    const buttons = [...document.querySelectorAll('[data-view="estimate"] tbody th button')];
    fireEvent.click(buttons[3] as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: "Calcola l'incertezza" }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/simulazioni/), { timeout: 20000 });
    expect(screen.getByRole('status').textContent).toMatch(/risulta migliore nel \d+%/);
    expect(screen.getByRole('status').textContent).toMatch(/solo l'incertezza dovuta al campione/);
    // changing the start clears the old result
    fireEvent.click(buttons[0] as HTMLElement);
    expect(screen.queryByRole('status')).toBeNull();
  }, 40000);

  it('shows a players check from an archive, only as a hint: jerseys in common and the ones missing on each side', async () => {
    await withDemo();
    const HEAD = 'gara_id;set;rally;vinto_da;fase;P_squadra;P_avversaria;ricostruzione_affidabile';
    const zipBytes = await zip({
      'csv/rally.csv': [HEAD, 'm1;1;1;squadra;BP;1;4;si', 'm1;1;2;avversaria;CP;1;4;si'].join('\r\n'),
      'csv/atleti.csv': ['gara_id;squadra;nome_squadra;numero;nome;possibile_palleggiatore;libero', 'm1;squadra;X;10;Pal;si;', 'm1;squadra;X;4;Sch;no;', 'm1;squadra;X;99;Altro;no;'].join('\r\n'),
    }, 0);
    const file = new File([zipBytes as BlobPart], 'gara.zrv');
    Object.defineProperty(file, 'arrayBuffer', { value: async () => zipBytes.buffer });
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [file] } });
    await waitFor(() => expect(document.querySelector('[data-view="roster-check"]')).toBeTruthy());
    const box = document.querySelector('[data-view="roster-check"]') as HTMLElement;
    expect(box.textContent).toMatch(/in comune con la squadra scelta: 2/);
    expect(box.textContent).toMatch(/Nell'archivio ma non nella squadra: #99 Altro/);
    expect(box.textContent).toMatch(/Nella squadra ma non nell'archivio:/);
    expect(box.textContent).toMatch(/nessuna statistica individuale/);
  });

  it('shows the import of the data in evidence, even before a team is chosen, and above the data of the team', async () => {
    render(<App />);
    await go('Dati');
    const card = document.querySelector('[data-view="stats-import"]') as HTMLElement;
    expect(card).toBeTruthy();
    expect(card.textContent).toContain('Importa dati');
    expect(card.textContent).toContain('.dvw');
    expect(card.querySelector('input[type="file"]')).toBeNull();
    await go('Squadre');
    fireEvent.click(screen.getByRole('button', { name: 'Carica squadre dimostrative' }));
    await go('Dati');
    const ready = await waitFor(() => { const c = document.querySelector('[data-view="stats-import"]') as HTMLElement; if (!c.querySelector('input[type="file"]')) throw new Error('no file input'); return c; });
    const dataFor = [...document.querySelectorAll('.stats-view h2')].find((h) => h.textContent === 'Dati di una squadra' || (/^Dati/.test(h.textContent ?? '') && !/facoltativi/.test(h.textContent ?? '')))!;
    expect(dataFor).toBeTruthy();
    expect(ready.compareDocumentPosition(dataFor) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('archive of matches', () => {
  const openDvw = async (name = 'set1.dvw') => {
    const bytes = new Uint8Array(readFileSync(`${process.cwd()}/src/import/datavolley/fixtures/demo-hollywood-blockers-melodic-spikers.dvw`));
    const file = new File([bytes as BlobPart], name);
    Object.defineProperty(file, 'arrayBuffer', { value: async () => bytes.buffer });
    fireEvent.change(document.querySelector('input[type="file"]') as HTMLInputElement, { target: { files: [file] } });
    await waitFor(() => expect(document.querySelector('[data-view="import-preview"]')).toBeTruthy());
  };
  const clickUse = () => fireEvent.click(screen.getByRole('button', { name: /Usa questi dati/ }));

  it('archives the match with its date and also the other team of the file, which stays out of the analyses until it is matched', async () => {
    await withDemo();
    await openDvw();
    fireEvent.change(screen.getByLabelText('Data della partita (se la conosci)'), { target: { value: '2026-03-01' } });
    expect(screen.getByLabelText(/Archivia anche i dati di Melodic Spikers/)).toBeTruthy();
    clickUse();
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Archiviato.'));
    // two records stored, but only the one of our team has an entry for the analyses
    await waitFor(async () => { expect((await listMatches())).toHaveLength(2); });
    expect(Object.keys(await loadStats())).toEqual(['demo-hollywood-blockers']);
    tab('Partite e nomi');
    expect(document.querySelectorAll('[data-view="archive"] tbody tr')).toHaveLength(2);
    expect(screen.getByText('Non associata (fuori dalle analisi)')).toBeTruthy();
    // the user matches the name: the record enters the analyses
    fireEvent.change(screen.getByLabelText('Associa "Melodic Spikers" a'), { target: { value: 'demo-melodic-spikers' } });
    fireEvent.click(screen.getByRole('button', { name: 'Associa' }));
    await waitFor(async () => expect(Object.keys(await loadStats()).sort()).toEqual(['demo-hollywood-blockers', 'demo-melodic-spikers']));
    expect(screen.getByText(/"Melodic Spikers" è Melodic Spikers/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Annulla l\'associazione di "Melodic Spikers"' }));
    await waitFor(async () => expect(Object.keys(await loadStats())).toEqual(['demo-hollywood-blockers']));
  });

  it('proposes the date written in the file, which the user can still change', async () => {
    await withDemo();
    await openDvw();
    const date = screen.getByLabelText('Data della partita (se la conosci)') as HTMLInputElement;
    expect(date.value).toBe('2024-11-03');
    fireEvent.change(date, { target: { value: '2024-03-11' } });
    expect(date.value).toBe('2024-03-11');
    clickUse();
    await waitFor(async () => expect((await listMatches()).map((m) => m.playedOn)).toEqual(['2024-03-11', '2024-03-11']));
  });

  it('asks before archiving the same match twice, and replaces it only when told', async () => {
    await withDemo();
    await openDvw();
    fireEvent.change(screen.getByLabelText('Data della partita (se la conosci)'), { target: { value: '2026-03-01' } });
    clickUse();
    await waitFor(async () => expect(await listMatches()).toHaveLength(2));
    await openDvw('again.dvw');
    fireEvent.change(screen.getByLabelText('Data della partita (se la conosci)'), { target: { value: '2026-03-01' } });
    clickUse();
    await waitFor(() => expect(document.querySelector('[data-view="duplicate"]')?.textContent).toMatch(/già archiviata/));
    fireEvent.click(screen.getByRole('button', { name: 'Non importare' }));
    expect((await listMatches())).toHaveLength(2);
    await openDvw('third.dvw');
    fireEvent.change(screen.getByLabelText('Data della partita (se la conosci)'), { target: { value: '2026-03-01' } });
    clickUse();
    fireEvent.click(screen.getByRole('button', { name: 'Sostituisci la partita già archiviata' }));
    await waitFor(() => expect(document.querySelector('[data-view="duplicate"]')).toBeNull());
    await waitFor(async () => expect((await listMatches())).toHaveLength(2));
  });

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
    await waitFor(() => expect(screen.getByText(/Partite archiviate per questa squadra: 3. Considerate nel calcolo: 3./)).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Partite considerate nel calcolo'), { target: { value: '3' } });
    expect(screen.getByText(/Considerate nel calcolo: 3./)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Partite considerate nel calcolo'), { target: { value: '' } });
    tab('Partite e nomi');
    expect(document.querySelector('[data-view="history"]')?.textContent).toContain('2026-03-10');
    expect(document.querySelectorAll('[data-view="history"] tbody tr')).toHaveLength(6);
  });

  it('deletes one archived match', async () => {
    await withDemo();
    await importFor({ ...sample('Hollywood Blockers', 0.62, 0.4, 10), period: { from: '2026-01-10', to: '2026-01-10' } });
    clickUse();
    await waitFor(() => expect(screen.getByRole('status')).toBeTruthy());
    tab('Partite e nomi');
    fireEvent.click(screen.getByRole('button', { name: 'Elimina la partita Hollywood Blockers del 2026-01-10' }));
    await waitFor(async () => expect(await listMatches()).toHaveLength(0));
    expect(await loadStats()).toEqual({});
  });

  it('deletes the selected matches, or all of them, only after a confirmation', async () => {
    await withDemo();
    for (const [d, n] of [['2026-01-10', 10], ['2026-02-10', 20], ['2026-03-10', 40]] as const) {
      const before = (await listMatches()).length;
      await importFor({ ...sample('Hollywood Blockers', 0.62, 0.4, n), period: { from: d, to: d } });
      clickUse();
      await waitFor(async () => expect(await listMatches()).toHaveLength(before + 1));
    }
    tab('Partite e nomi');
    await waitFor(() => expect(document.querySelectorAll('[data-arch-select]')).toHaveLength(3));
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
    tab('Squadre');
    const row = await waitFor(() => { const r = document.querySelector('[data-view="stats-teams"] [data-team-row]'); expect(r).toBeTruthy(); return r!; });
    expect(document.querySelector('[data-view="stats-teams"] [data-team-own]')).toBeNull();
    fireEvent.click(row.querySelector('[data-team-card-open]')!);
    expect(document.querySelector('[data-view="stats-teams"] [data-team-card]')).toBeTruthy();
    const [own, opp] = [...document.querySelectorAll('.stats-view .controls select')] as HTMLSelectElement[];
    const ownChoices = [...own!.options].map((o) => o.value);
    expect(ownChoices).not.toContain(opp!.value);
    expect([...opp!.options].map((o) => o.value)).not.toContain(own!.value);
  });

  it('filters, sorts and pages the archive', async () => {
    await withDemo();
    for (let k = 1; k <= 12; k++) {
      const d = `2026-01-${String(k).padStart(2, '0')}`;
      await importFor({ ...sample(k % 2 ? 'Hollywood Blockers' : 'Melodic Spikers', 0.62, 0.4, 10 + k), period: { from: d, to: d } });
      clickUse();
      await waitFor(async () => expect(await listMatches()).toHaveLength(k));
    }
    tab('Partite e nomi');
    // ten rows a page, the newest first
    await waitFor(() => expect(document.querySelectorAll('[data-view="archive"] [data-arch-select]')).toHaveLength(10));
    expect(document.querySelector('[data-view="archive"] tbody th')!.textContent).toBe('2026-01-12');
    fireEvent.click(document.querySelector('[data-view="archive"] [data-page="next"]')!);
    expect(document.querySelectorAll('[data-view="archive"] [data-arch-select]')).toHaveLength(2);
    fireEvent.click(document.querySelector('[data-view="archive"] [data-sort="date"]')!);
    expect(document.querySelector('[data-view="archive"] tbody th')!.textContent).toBe('2026-01-01');
    fireEvent.change(document.querySelector('[data-view="archive"] [data-table-filter]')!, { target: { value: 'melodic' } });
    expect(document.querySelectorAll('[data-view="archive"] [data-arch-select]')).toHaveLength(6);
  });

  it('forgets the match of a name with a team when no match of that name is left', async () => {
    await withDemo();
    await importFor({ ...sample('Hollywood Blockers', 0.62, 0.4, 10), period: { from: '2026-01-10', to: '2026-01-10' } });
    clickUse();
    await waitFor(async () => expect(await listMatches()).toHaveLength(1));
    const { matchName, loadAliases } = await import('../storage/matches');
    await matchName('Hollywood Blockers', 'demo-hollywood-blockers');
    tab('Partite e nomi');
    fireEvent.click(await screen.findByRole('button', { name: 'Elimina la partita Hollywood Blockers del 2026-01-10' }));
    await waitFor(async () => expect(await listMatches()).toHaveLength(0));
    await waitFor(async () => expect(Object.keys(await loadAliases())).not.toContain('hollywood blockers'));
  });
});
