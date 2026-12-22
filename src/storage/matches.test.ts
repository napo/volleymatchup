// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later

import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { sample } from '../core/stats/test-data';
import { closeDatabase, DB_NAME, writeSetting, readSetting } from './db';
import { addMatch, deleteMatch, listMatches, loadAliases, makeRecord, matchName, releaseTeam, saveMatch, teamOfName, unmatchName } from './matches';
import { loadStats, savePeriod } from './stats';

afterEach(async () => { await closeDatabase(); indexedDB.deleteDatabase(DB_NAME); });

const day = (d: string | null) => d === null ? null : d;
const rec = (teamId: string | null, name: string, d: string | null, n = 10) => makeRecord(teamId, sample(name, 0.6, 0.4, n), 'json', { playedOn: day(d) });

describe('archive of matches', () => {
  it('keeps one record per match and sums them for the team', async () => {
    await saveMatch(rec('t1', 'Trento', '2026-01-10', 10));
    await saveMatch(rec('t1', 'Trento', '2026-02-10', 20));
    const s = (await loadStats()).t1!;
    expect(s.matches).toBe(2);
    expect(s.data.rotations[0]!.cp.rallies).toBe(30);
    expect(s.origin).toBe('import');
  });
  it('limits the sum to the latest matches when a period is chosen', async () => {
    await saveMatch(rec('t1', 'Trento', '2026-01-10', 10));
    await saveMatch(rec('t1', 'Trento', '2026-02-10', 20));
    await saveMatch(rec('t1', 'Trento', '2026-03-10', 40));
    await savePeriod(2);
    const s = (await loadStats()).t1!;
    expect(s.matches).toBe(2);
    expect(s.data.rotations[0]!.cp.rallies).toBe(60);
  });
  it('keeps records not matched to a team out of every analysis', async () => {
    await saveMatch(rec(null, 'Verona', '2026-01-10'));
    expect(await listMatches()).toHaveLength(1);
    expect(await loadStats()).toEqual({});
  });
  it('asks before a match that is already there, and replaces or skips on request', async () => {
    expect(await addMatch(rec('t1', 'Trento', '2026-01-10'))).toBe('saved');
    expect(await addMatch(rec('t1', 'Trento', '2026-01-10'))).toBe('duplicate');
    expect(await addMatch(rec('t1', 'Trento', '2026-01-10'), 'skip')).toBe('skipped');
    expect(await listMatches()).toHaveLength(1);
    expect(await addMatch(rec('t1', 'Trento', '2026-01-10'), 'replace')).toBe('replaced');
    expect(await listMatches()).toHaveLength(1);
    expect(await addMatch(rec('t1', 'Trento', '2026-01-11'))).toBe('saved');
  });
  it('a match imported again with its sequence replaces the copy without it, and the sequence is kept in the store', async () => {
    expect(await addMatch(rec('t1', 'Trento', '2026-01-10'))).toBe('saved');
    const sequence = { version: 1 as const, starts: [{ set: 1, setterPosition: 1 as const, serving: true }], serveTurns: 1, servers: [{ number: '7', turns: 1, serves: 2 }] };
    const withSeq = makeRecord('t1', sample('Trento', 0.6, 0.4, 10), 'json', { playedOn: '2026-01-10', sequence });
    expect(await addMatch(withSeq, 'skip')).toBe('replaced');
    const all = await listMatches();
    expect(all).toHaveLength(1);
    expect(all[0]!.sequence).toEqual(sequence);
    expect(await addMatch(makeRecord('t1', sample('Trento', 0.6, 0.4, 10), 'json', { playedOn: '2026-01-10', sequence }), 'skip')).toBe('skipped');
  });
  it('keeps a single typed record per team', async () => {
    await saveMatch(makeRecord('t1', sample('Trento', 0.6, 0.4, 10), 'manual'));
    await saveMatch(makeRecord('t1', sample('Trento', 0.6, 0.4, 20), 'manual'));
    const all = await listMatches();
    expect(all).toHaveLength(1);
    expect((await loadStats()).t1!.origin).toBe('manual');
  });
  it('turns the counts saved before the archive into matches with an unknown date, once', async () => {
    await writeSetting('stats', { t1: { data: sample('Trento', 0.6, 0.4, 10), origin: 'import', savedAt: '2025-12-01T00:00:00Z' }, t2: { data: sample('Bolzano', 0.6, 0.4, 10), origin: 'manual', savedAt: '' }, bad: { data: { x: 1 } } });
    const all = await listMatches();
    expect(all.map((m) => `${m.teamId}:${m.source}:${m.playedOn}`).sort()).toEqual(['t1:earlier:null', 't2:manual:null']);
    expect(await readSetting('stats')).toBeUndefined();
    expect(await readSetting('stats.unreadable')).toEqual({ bad: { data: { x: 1 } } });
    expect(await listMatches()).toHaveLength(2);
  });
  it('drops a damaged record when reading', async () => {
    const { openDatabase } = await import('./db');
    await (await openDatabase()).put('matches', { id: 'x', teamId: 't1', data: { format: 'nope' } } as never);
    await saveMatch(rec('t1', 'Trento', null));
    expect(await listMatches()).toHaveLength(1);
  });
  it('deletes a match', async () => {
    const r = rec('t1', 'Trento', null);
    await saveMatch(r);
    await deleteMatch(r.id);
    expect(await listMatches()).toHaveLength(0);
  });
});

describe('names of the files matched to teams', () => {
  it('matches a name once for all the records waiting with it, and can undo', async () => {
    await saveMatch(rec(null, 'Pallavolo  TRENTO', '2026-01-10'));
    await saveMatch(rec(null, 'Verona', '2026-01-10'));
    await matchName('pallavolo trento', 't1');
    expect(teamOfName(await loadAliases(), 'Pallavolo Trento!')).toBe('t1');
    expect((await listMatches()).map((m) => m.teamId).sort()).toEqual([null, 't1']);
    await unmatchName('Pallavolo Trento');
    expect(teamOfName(await loadAliases(), 'Pallavolo Trento')).toBeNull();
    expect((await listMatches()).every((m) => m.teamId === null)).toBe(true);
  });
});

describe('the same match from two formats', () => {
  const data = sample('Trento', 0.6, 0.4, 10);
  const facts = { lineups: [{ six: ['1', '2', '3', '4', '5', '6'], setter: '1' }], liberoFor: ['3'] };
  const seqA = { sets: [] } as never;
  it('a scoresheet after the scout keeps the scout record, with its players and role facts', async () => {
    await addMatch(makeRecord('t1', data, 'dvw', { playedOn: '2026-01-10', players: [{ number: '1', name: 'A' }], roleFacts: facts }), 'skip');
    expect(await addMatch(makeRecord('t1', data, 'referto', { playedOn: '2026-01-10', sequence: seqA }), 'skip')).toBe('replaced');
    const [m, ...rest] = await listMatches();
    expect(rest).toHaveLength(0);
    expect(m!.source).toBe('dvw');
    expect(m!.roleFacts).toEqual(facts);
    expect(m!.players).toHaveLength(1);
  });
  it('the scout after the scoresheet takes its place and keeps what only the scoresheet had', async () => {
    await addMatch(makeRecord('t1', data, 'referto', { playedOn: '2026-01-10', championship: 'Serie C' }), 'skip');
    expect(await addMatch(makeRecord('t1', data, 'dvw', { playedOn: '2026-01-10', roleFacts: facts }), 'skip')).toBe('replaced');
    const [m, ...rest] = await listMatches();
    expect(rest).toHaveLength(0);
    expect(m!.source).toBe('dvw');
    expect(m!.roleFacts).toEqual(facts);
    expect(m!.championship).toBe('Serie C');
  });
  it('the same file twice changes nothing', async () => {
    await addMatch(makeRecord('t1', data, 'dvw', { playedOn: '2026-01-10' }), 'skip');
    expect(await addMatch(makeRecord('t1', data, 'dvw', { playedOn: '2026-01-10' }), 'skip')).toBe('skipped');
  });
});

describe('deleting a team', () => {
  it('sends its imported matches back to waiting, drops its typed counts and the names matched to it', async () => {
    await matchName('Trento', 't1');
    await saveMatch(rec('t1', 'Trento', '2026-01-10'));
    await saveMatch(makeRecord('t1', sample('Trento', 0.6, 0.4, 10), 'manual'));
    expect(await releaseTeam('t1')).toBe(1);
    const all = await listMatches();
    expect(all).toHaveLength(1);
    expect(all[0]!.teamId).toBeNull();
    expect(teamOfName(await loadAliases(), 'Trento')).toBeNull();
    await matchName('Trento', 't2');
    expect((await listMatches())[0]!.teamId).toBe('t2');
  });
  it('an alias to a team that is gone counts as no match', () => {
    expect(teamOfName({ trento: 'gone' }, 'Trento', new Set(['t1']))).toBeNull();
    expect(teamOfName({ trento: 't1' }, 'Trento', new Set(['t1']))).toBe('t1');
  });
});
