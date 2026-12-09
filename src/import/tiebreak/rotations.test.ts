// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The database comes from ./synthetic-db.ts: invented teams and rallies (there is no real Tiebreak Tech file in the
// repository). It is a check of the counting, not of every variant of the real format.

import { resolve } from 'path';
import { describe, expect, it, vi } from 'vitest';
import { DvwError, dvwPlayers, dvwRotations } from '../datavolley/rotations';
import { readTiebreak, tiebreakGames, TIEBREAK_LABEL } from './rotations';
import { buildDb } from './synthetic-db';

// In the tests the engine is read from node_modules instead of being served by the bundler.
vi.mock('sql.js/dist/sql-wasm.wasm?url', () => ({ default: resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm') }));

describe('Tiebreak Tech database to matchup-rotations', () => {
  it('lists the games of the file', async () => {
    const games = await tiebreakGames(await buildDb());
    expect(games.map((g) => [g.id, g.homeTeamName, g.awayTeamName])).toEqual([[1, 'Aurora Volley', 'Boreal Club'], [2, 'Boreal Club', 'Aurora Volley']]);
  });

  it('counts the rallies of the home team by setter position, serving (BP) and receiving (CP)', async () => {
    const file = await readTiebreak(await buildDb(), 1);
    expect(file.label).toBe(TIEBREAK_LABEL);
    expect(file.names).toEqual({ home: 'Aurora Volley', away: 'Boreal Club' });
    const d = dvwRotations(file, 'home');
    expect(d.source.app).toBe(TIEBREAK_LABEL);
    expect(d.sample).toMatchObject({ matches: 1, sets: 1, rallies: 4, excludedRallies: 0 });
    const p1 = d.rotations.find((r) => r.setterPosition === 1)!;
    expect(p1.bp).toEqual({ rallies: 2, won: 1 });
    expect(p1.cp).toEqual({ rallies: 2, won: 1 });
    expect(d.rotations.filter((r) => r.setterPosition !== 1).every((r) => r.bp.rallies === 0 && r.cp.rallies === 0)).toBe(true);
  });

  it('counts the other team from its own setter positions', async () => {
    const d = dvwRotations(await readTiebreak(await buildDb(), 1), 'away');
    expect(d.rotations.find((r) => r.setterPosition === 4)!.bp).toEqual({ rallies: 2, won: 1 });
    expect(d.rotations.find((r) => r.setterPosition === 5)!.cp).toEqual({ rallies: 2, won: 1 });
    // What one team serves, the other receives: the two views of the same rallies add up.
    const h = dvwRotations(await readTiebreak(await buildDb(), 1), 'home');
    const total = (x: typeof d, k: 'bp' | 'cp') => x.rotations.reduce((n, r) => n + r[k].rallies, 0);
    expect(total(h, 'bp')).toBe(total(d, 'cp'));
    expect(total(h, 'cp')).toBe(total(d, 'bp'));
  });

  it('gives the players of a team for the roster check, without any statistic', async () => {
    const file = await readTiebreak(await buildDb(), 1);
    expect(dvwPlayers(file, 'home').map((p) => p.number)).toEqual(['4', '7', '9', '11', '14', '16']);
  });

  it('says so when the game has no scouted rally', async () => {
    await expect(readTiebreak(await buildDb(), 2)).rejects.toMatchObject({ code: 'notTiebreak' });
  });

  it('refuses a file that is not a Tiebreak database', async () => {
    const junk = new TextEncoder().encode('this is not a database');
    await expect(tiebreakGames(junk)).rejects.toBeInstanceOf(DvwError);
    await expect(readTiebreak(junk)).rejects.toMatchObject({ code: 'notTiebreak' });
  });
});
