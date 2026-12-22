// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later

import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { demoSetup } from '../core/team/demo';
import { duplicateLineup, lineupFromRoster } from '../core/team/team';
import { standardLayout } from '../core/schemes/schemes';
import { closeDatabase } from './db';
import { deleteScheme, deleteTeam, listLineups, listSchemes, listTeams, saveLineup, saveScheme, saveTeam } from './roster';

afterEach(async () => { await closeDatabase(); indexedDB.deleteDatabase('volleymatchup'); });

describe('roster storage', () => {
  it('saves teams and lineups, lists them back and keeps the stable ids', async () => {
    const [team] = demoSetup().teams;
    await saveTeam(team!);
    const lineup = lineupFromRoster(team!, 'Start');
    await saveLineup(lineup);
    await saveLineup(duplicateLineup(lineup, 'Start (copy)'));
    expect((await listTeams()).map((t) => t.id)).toEqual([team!.id]);
    const lineups = await listLineups(team!.id);
    expect(lineups).toHaveLength(2);
    expect(new Set(lineups.map((l) => l.id)).size).toBe(2);
    expect(lineups.find((l) => l.id === lineup.id)!.assignment.setter).toBe(team!.players.find((p) => p.role === 'setter')!.id);
  });
  it('deletes the lineups of a deleted team', async () => {
    const [a, b] = demoSetup().teams;
    await saveTeam(a!); await saveTeam(b!);
    await saveLineup(lineupFromRoster(a!, 'x')); await saveLineup(lineupFromRoster(b!, 'y'));
    await deleteTeam(a!.id);
    expect((await listTeams()).map((t) => t.id)).toEqual([b!.id]);
    expect(await listLineups()).toHaveLength(1);
  });
  it('keeps custom schemes in the archive for reuse', async () => {
    const scheme = { id: 's1', name: 'Mia ricezione', view: 'reception' as const, layouts: { 1: standardLayout({ view: 'reception' }, 1) }, updatedAt: '2026-01-01' };
    await saveScheme(scheme);
    expect(await listSchemes()).toMatchObject([{ ...scheme, updatedAt: expect.any(String) }]);
    await deleteScheme('s1');
    expect(await listSchemes()).toEqual([]);
  });
});
