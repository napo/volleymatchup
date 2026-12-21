// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { zip } from './test-zip';
import { dataFromCsv, matchesFromCsv, parseCsv, readZrv, readZrvMatches, ZrvError } from './zrv';

// ---- invented rallies (fictitious) ----
const HEAD = ['gara_id', 'set', 'rally', 'vinto_da', 'fase', 'P_squadra', 'P_avversaria', 'ricostruzione_affidabile'];
const rallyCsv = (rows: string[][]): string => '﻿' + [HEAD, ...rows].map((r) => r.join(';')).join('\r\n') + '\r\n';
const GARE = '﻿gara_id;data;squadra;avversaria\r\nm1;2026-01-10;"Team ""Rossa""";Team Blu\r\nm2;2026-01-17;"Team ""Rossa""";Team Blu\r\n';
const ROWS = [
  ['m1', '1', '1', 'squadra', 'BP', '1', '4', 'si'],
  ['m1', '1', '2', 'avversaria', 'BP', '1', '4', 'si'],
  ['m1', '1', '3', 'squadra', 'CP', '1', '4', 'si'],
  ['m1', '1', '4', 'squadra', 'CP', '6', '3', 'si'],
  ['m1', '1', '5', 'avversaria', 'CP', '', '3', 'si'],   // P of the team unknown: left out
  ['m2', '2', '1', 'squadra', 'BP', '2', '5', 'no'],     // not reliably rebuilt: left out
  ['m2', '2', '2', 'avversaria', 'CP', '2', '5', 'si'],
];

describe('csv and counts', () => {
  it('parses quotes, BOM and CRLF', () => {
    expect(parseCsv(GARE)[1]).toEqual(['m1', '2026-01-10', 'Team "Rossa"', 'Team Blu']);
  });
  it('counts the rallies of the analysed team by setter position and phase, and states what was left out', () => {
    const d = dataFromCsv(rallyCsv(ROWS), GARE, 'own');
    expect(d.team.name).toBe('Team "Rossa"');
    expect(d.sample).toMatchObject({ matches: 2, sets: 2, rallies: 5, excludedRallies: 2, reconstructed: true });
    expect(d.rotations.find((r) => r.setterPosition === 1)).toMatchObject({ bp: { rallies: 2, won: 1 }, cp: { rallies: 1, won: 1 } });
    expect(d.rotations.find((r) => r.setterPosition === 6)!.cp).toEqual({ rallies: 1, won: 1 });
    expect(d.rotations.find((r) => r.setterPosition === 2)).toMatchObject({ bp: { rallies: 0, won: 0 }, cp: { rallies: 1, won: 0 } });
  });
  it('reads the other team with the phase turned around (its BP is the file CP)', () => {
    const d = dataFromCsv(rallyCsv(ROWS), GARE, 'other');
    expect(d.team.name).toBe('Team Blu');
    // file rally m1/1/1: own serves (BP) and wins -> the other team receives (CP) and loses, with P4
    expect(d.rotations.find((r) => r.setterPosition === 4)).toMatchObject({ cp: { rallies: 2, won: 1 }, bp: { rallies: 1, won: 0 } });
  });
  it('refuses a file without the expected columns or without usable rallies', () => {
    expect(() => dataFromCsv('a;b\r\n1;2\r\n', null, 'own')).toThrowError(ZrvError);
    expect(() => dataFromCsv(rallyCsv([['m1', '1', '1', 'squadra', 'BP', '', '', 'si']]), null, 'own')).toThrowError(/noRallies/);
  });
});

describe('.zrv archive', () => {
  for (const method of [0, 8] as const) {
    it(`reads rally.csv from a zip (${method === 0 ? 'stored' : 'deflate'})`, async () => {
      const bytes = await zip({ 'archivio.json': JSON.stringify({ format: 'referto-volley-archivio', version: 2, app: { version: '0.44.0' } }), 'csv/rally.csv': rallyCsv(ROWS), 'csv/gare.csv': GARE }, method);
      const d = await readZrv(bytes, 'own');
      expect(d.sample.rallies).toBe(5);
      expect(d.source.version).toBe('archive v2, app 0.44.0');
    });
  }
  it('refuses a file that is not a zip, a zip without rally.csv, and a damaged entry', async () => {
    await expect(readZrv(new TextEncoder().encode('hello'), 'own')).rejects.toMatchObject({ code: 'notZip' });
    await expect(readZrv(await zip({ 'csv/gare.csv': GARE }, 0), 'own')).rejects.toMatchObject({ code: 'missing' });
    const bad = await zip({ 'csv/rally.csv': rallyCsv(ROWS) }, 8);
    bad.set([0xff, 0xff, 0xff, 0xff], 45);
    await expect(readZrv(bad, 'own')).rejects.toBeInstanceOf(ZrvError);
  });
});

describe('players of the archive (only for checking)', () => {
  const ATLETI = '﻿gara_id;squadra;nome_squadra;numero;nome;possibile_palleggiatore;libero\r\nm1;squadra;Rossa;7;Rossi;no;\r\nm1;squadra;Rossa;12;;si;\r\nm2;squadra;Rossa;7;Rossi A.;no;\r\nm1;avversaria;Blu;9;Bianchi;no;\r\nm1;squadra;Rossa;x;Errato;no;\r\n';
  it('lists the players of one team once by jersey number, ignoring a number that is not one', async () => {
    const { playersFromCsv } = await import('./zrv');
    expect(playersFromCsv(ATLETI, 'own')).toEqual([{ number: '7', name: 'Rossi' }, { number: '12', name: '' }]);
    expect(playersFromCsv(ATLETI, 'other')).toEqual([{ number: '9', name: 'Bianchi' }]);
    expect(playersFromCsv('a;b\r\n1;2\r\n', 'own')).toEqual([]);
  });
  it('compares jersey numbers with a team without deciding anything', async () => {
    const { compareRosters } = await import('./zrv');
    const c = compareRosters([{ number: '7', name: 'R' }, { number: '12', name: '' }, { number: '20', name: 'X' }], ['7', '12', '5']);
    expect(c.both).toEqual(['7', '12']);
    expect(c.onlyArchive).toEqual([{ number: '20', name: 'X' }]);
    expect(c.onlyTeam).toEqual(['5']);
  });
  it('reads atleti.csv from the zip, and returns nothing when the file is absent or the zip is damaged', async () => {
    const { readZrvPlayers } = await import('./zrv');
    const withIt = await zip({ 'csv/rally.csv': rallyCsv(ROWS), 'csv/atleti.csv': ATLETI }, 8);
    expect((await readZrvPlayers(withIt, 'own')).map((p) => p.number)).toEqual(['7', '12']);
    expect(await readZrvPlayers(await zip({ 'csv/rally.csv': rallyCsv(ROWS) }, 0), 'own')).toEqual([]);
    expect(await readZrvPlayers(new Uint8Array([1, 2, 3]), 'own')).toEqual([]);
  });
});

describe('an archive read match by match', () => {
  const GARE2 = '\uFEFFgara_id;data;campionato;squadra;avversaria\r\nm1;10/01/2026;Serie C;Rossa;Blu\r\nm2;2026-01-17;Serie C;Rossa;Verde\r\n';
  it('gives each match the numbers and names of both teams, with the libero', () => {
    const atleti = '\uFEFFgara_id;squadra;nome_squadra;numero;nome;possibile_palleggiatore;libero\r\nm1;squadra;Rossa;7;ROSSI ANNA;no;\r\nm1;squadra;Rossa;3;BIANCHI LUCA;no;L1\r\nm1;avversaria;Blu;12;VERDI;no;\r\nm2;squadra;Rossa;9;NERI;no;\r\n';
    const ms = matchesFromCsv(rallyCsv(ROWS), GARE2, '', atleti);
    expect(ms[0]!.players.own).toEqual([{ number: '3', name: 'BIANCHI LUCA', libero: true }, { number: '7', name: 'ROSSI ANNA' }]);
    expect(ms[0]!.players.other).toEqual([{ number: '12', name: 'VERDI' }]);
    expect(ms[1]!.players.own.map((p) => p.number)).toEqual(['9']);
  });
  it('gives each match its date, championship, names and counts of both teams', async () => {
    const ms = matchesFromCsv(rallyCsv(ROWS), GARE2);
    expect(ms.map((m) => [m.garaId, m.date, m.championship, m.names.own, m.names.other])).toEqual([
      ['m1', '2026-01-10', 'Serie C', 'Rossa', 'Blu'],
      ['m2', '2026-01-17', 'Serie C', 'Rossa', 'Verde'],
    ]);
    const m1 = ms[0]!.own;
    if (typeof m1 === 'string') throw new Error(m1);
    expect(m1.sample).toMatchObject({ matches: 1, rallies: 4 });
    expect(m1.period).toEqual({ from: '2026-01-10', to: '2026-01-10' });
    // the same archive zipped
    const bytes = await zip({ 'csv/rally.csv': rallyCsv(ROWS), 'csv/gare.csv': GARE2 }, 8);
    expect((await readZrvMatches(bytes)).length).toBe(2);
  });
});

describe('the order of the rallies of an archive', () => {
  it('gives the start of each set, the service turns and the serves in a row of each server', () => {
    const head = ['gara_id', 'set', 'rally', 'vinto_da', 'fase', 'al_servizio_squadra', 'al_servizio_numero', 'P_squadra', 'P_avversaria', 'ricostruzione_affidabile'];
    const rows = [
      ['g', '1', '1', 'squadra', 'BP', 'squadra', '7', '1', '4', 'si'],
      ['g', '1', '2', 'avversaria', 'BP', 'squadra', '7', '1', '4', 'si'],
      ['g', '1', '3', 'squadra', 'CP', 'avversaria', '12', '1', '4', 'si'],
      ['g', '1', '4', 'squadra', 'BP', 'squadra', '9', '6', '4', 'si'],
      ['g', '2', '1', 'avversaria', 'CP', 'avversaria', '3', '3', '2', 'si'],
    ];
    const csv = '\uFEFF' + [head, ...rows].map((r) => r.join(';')).join('\r\n') + '\r\n';
    const [m] = matchesFromCsv(csv, null);
    expect(m!.sequence.own!.starts).toEqual([{ set: 1, setterPosition: 1, serving: true }, { set: 2, setterPosition: 3, serving: false }]);
    expect(m!.sequence.other!.starts).toEqual([{ set: 1, setterPosition: 4, serving: false }, { set: 2, setterPosition: 2, serving: true }]);
    expect(m!.sequence.own!.servers).toEqual([{ number: '7', turns: 1, serves: 2 }, { number: '9', turns: 1, serves: 1 }]);
    // an archive without the serving columns gives no sequence, never an invented one
    expect(matchesFromCsv(rallyCsv(ROWS), null)[0]!.sequence.own).toBeNull();
  });
});
