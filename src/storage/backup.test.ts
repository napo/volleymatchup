// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later

import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { sample } from '../core/stats/test-data';
import { lineupFromRoster, newPlayer, newTeam } from '../core/team/team';
import { applyBackup, BACKUP_VERSION, exportBackup, overlapOf, readBackup } from './backup';
import { closeDatabase, DB_NAME, openDatabase, readSetting, writeSetting } from './db';
import { loadAliases, makeRecord, saveMatch } from './matches';
import { listLineups, listTeams, saveLineup, saveTeam } from './roster';

afterEach(async () => { await closeDatabase(); indexedDB.deleteDatabase(DB_NAME); });

async function wipe(): Promise<void> {
  const db = await openDatabase();
  for (const s of ['settings', 'teams', 'lineups', 'schemes', 'matches'] as const) await db.clear(s);
}

async function fill(): Promise<void> {
  const team = { ...newTeam('Trento'), players: [newPlayer(1, 'setter', 'A'), { ...newPlayer(7, 'middle1'), roleSource: 'deduced' as const }] };
  await saveTeam(team);
  await saveLineup(lineupFromRoster(team, 'Set 1'));
  await saveMatch(makeRecord(team.id, sample('Trento', 0.6, 0.4, 10), 'dvw', { playedOn: '2026-01-10' }));
  await writeSetting('teamAliases', { trento: team.id });
  await writeSetting('coachHistory', [{ chosen: 'S1' }]);
}

describe('full backup', () => {
  it('export, wipe, import: the data is the same', async () => {
    await fill();
    const before = await exportBackup('test');
    const text = JSON.stringify(before);
    await wipe();
    expect(await listTeams()).toEqual([]);
    const reading = readBackup(text);
    if (!reading.ok) throw new Error(reading.reason);
    expect(reading.counts).toMatchObject({ teams: 1, lineups: 1, matches: 1, settings: 2 });
    expect(await applyBackup(reading.backup, 'replace')).toBe(true);
    const after = await exportBackup('test');
    expect({ ...after, exportedAt: '' }).toEqual({ ...before, exportedAt: '' });
    expect((await listTeams())[0]!.players[1]!.roleSource).toBe('deduced');
    expect(await readSetting('coachHistory')).toEqual([{ chosen: 'S1' }]);
  });

  it('replace removes what was on the device, merge keeps it', async () => {
    await fill();
    const reading = readBackup(JSON.stringify(await exportBackup('test')));
    if (!reading.ok) throw new Error(reading.reason);
    await wipe();
    const other = newTeam('Bologna');
    await saveTeam(other);
    await writeSetting('teamAliases', { bologna: other.id });
    await writeSetting('coachHistory', [{ chosen: 'R4' }]);
    expect(await overlapOf(reading.backup)).toMatchObject({ teams: 0, settings: 2 });
    await applyBackup(reading.backup, 'merge');
    expect((await listTeams()).map((t) => t.name)).toEqual(['Bologna', 'Trento']);
    expect(Object.keys(await loadAliases()).sort()).toEqual(['bologna', 'trento']);
    expect(await readSetting('coachHistory')).toEqual([{ chosen: 'R4' }]);
    await applyBackup(reading.backup, 'replace');
    expect((await listTeams()).map((t) => t.name)).toEqual(['Trento']);
    expect(await readSetting('coachHistory')).toEqual([{ chosen: 'S1' }]);
  });

  it('drops the records it cannot use and counts them', () => {
    const r = readBackup(JSON.stringify({ format: 'matchup-backup', version: 1, teams: [{ id: 't', name: 'A', players: [] }, { name: 'no id' }], lineups: [{ id: 'l' }], matches: [{}], settings: [['k', 1], [2, 3]] }));
    if (!r.ok) throw new Error(r.reason);
    expect(r.counts).toEqual({ teams: 1, lineups: 0, schemes: 0, matches: 0, settings: 1 });
    expect(r.dropped).toEqual({ teams: 1, lineups: 1, schemes: 0, matches: 1, settings: 1 });
  });

  it('refuses what is not a backup, and a newer version with its own reason', () => {
    expect(readBackup('not json')).toEqual({ ok: false, reason: 'notJson' });
    expect(readBackup('{"format":"matchup-rotations"}')).toEqual({ ok: false, reason: 'notBackup' });
    expect(readBackup(JSON.stringify({ format: 'matchup-backup', version: BACKUP_VERSION + 1 }))).toEqual({ ok: false, reason: 'newer' });
  });

  it('a corrupt team in the store no longer breaks the list', async () => {
    const db = await openDatabase();
    await db.put('teams', { id: 'bad' } as never);
    await saveTeam(newTeam('Good'));
    expect((await listTeams()).map((t) => t.name)).toEqual(['Good']);
    expect(await listLineups()).toEqual([]);
  });
});
