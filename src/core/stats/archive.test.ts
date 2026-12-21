// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { championshipsOfTeam, inChampionships, fingerprint, isoDateOf, isSameMatch, latestMatches, normName, playedOnOf, recordsOfTeam, similarMatch, SOURCE_RANK, suggestTeam, sumRotations, type MatchRecord } from './archive';
import { sample } from './test-data';

const rec = (id: string, playedOn: string | null, n = 10, teamId: string | null = 't1', name = 'Trento'): MatchRecord => ({
  id, teamId, teamName: name, opponentName: null, source: 'json', playedOn, importedAt: `2026-01-0${id.length}T00:00:00Z`, data: sample(name, 0.6, 0.4, n),
});

describe('archive of matches', () => {
  it('sums counts, never rates, and keeps the sample size', () => {
    const a = rec('a', '2026-01-10', 10);
    const b = rec('bb', '2026-02-10', 20);
    const s = sumRotations([a, b])!;
    for (const p of [0, 1, 2, 3, 4, 5]) {
      expect(s.rotations[p]!.cp.rallies).toBe(a.data.rotations[p]!.cp.rallies + b.data.rotations[p]!.cp.rallies);
      expect(s.rotations[p]!.bp.won).toBe(a.data.rotations[p]!.bp.won + b.data.rotations[p]!.bp.won);
    }
    expect(s.sample.rallies).toBe(a.data.sample.rallies + b.data.sample.rallies);
    expect(s.sample.matches).toBe(a.data.sample.matches + b.data.sample.matches);
    expect(s.period).toEqual({ from: '2026-01-10', to: '2026-02-10' });
  });
  it('gives nothing for no record and the record itself for one', () => {
    expect(sumRotations([])).toBeNull();
    const a = rec('a', null);
    expect(sumRotations([a])).toBe(a.data);
  });
  it('sums the pairings only when every record has them', () => {
    const a = rec('a', null); const b = rec('bb', null);
    const pair = { own: 1, opponent: 2, bp: { rallies: 3, won: 1 }, cp: { rallies: 4, won: 2 } };
    a.data = { ...a.data, pairings: [pair] }; b.data = { ...b.data, pairings: [pair] };
    expect(sumRotations([a, b])!.pairings).toEqual([{ own: 1, opponent: 2, bp: { rallies: 6, won: 2 }, cp: { rallies: 8, won: 4 } }]);
    b.data = { ...b.data, pairings: undefined };
    expect(sumRotations([a, b])!.pairings).toBeUndefined();
  });
  it('recognises the same match imported twice, and never a typed one', () => {
    const a = rec('a', '2026-01-10');
    expect(isSameMatch(a, { ...rec('bb', '2026-01-10'), id: 'bb' })).toBe(true);
    expect(isSameMatch(a, rec('cc', '2026-01-11'))).toBe(false);
    expect(isSameMatch(a, rec('dd', '2026-01-10', 11))).toBe(false);
    expect(fingerprint({ ...a, source: 'manual' })).toBeNull();
  });
  it('takes the date of a single match from the period, not of a range', () => {
    const d = rec('a', null).data;
    expect(playedOnOf({ ...d, period: { from: '2026-03-01', to: '2026-03-01' } })).toBe('2026-03-01');
    expect(playedOnOf({ ...d, period: { from: '2026-03-01', to: '2026-04-01' } })).toBeNull();
    expect(playedOnOf(d)).toBeNull();
  });
  it('picks the latest matches, with the undated after the dated', () => {
    const r = [rec('a', '2026-01-10'), rec('bb', null), rec('ccc', '2026-03-10'), rec('dddd', '2026-02-10')];
    expect(latestMatches(r, 2).map((x) => x.id)).toEqual(['ccc', 'dddd']);
    expect(latestMatches(r, null).map((x) => x.id)).toEqual(['ccc', 'dddd', 'a', 'bb']);
    expect(latestMatches(r, 0)).toEqual([]);
  });
  it('only suggests a team for a name, never decides', () => {
    const teams = [{ id: 'x', name: 'Pallavolo Trento' }, { id: 'y', name: 'Bolzano' }];
    expect(normName('  Pallavolo  TRENTO! ')).toBe('pallavolo trento');
    expect(suggestTeam('pallavolo trento', teams)).toBe('x');
    expect(suggestTeam('Trento', teams)).toBe('x');
    expect(suggestTeam('Verona', teams)).toBeNull();
    expect(suggestTeam('Trento', [...teams, { id: 'z', name: 'Trento Volley' }])).toBeNull();
  });
  it('filters the records of a team and leaves the unassigned out', () => {
    expect(recordsOfTeam([rec('a', null), rec('bb', null, 10, null), rec('ccc', null, 10, 't2')], 't1').map((r) => r.id)).toEqual(['a']);
  });
  it('reads the date of a file, day first for the Italian formats, and refuses what is not a date', () => {
    expect(isoDateOf('2026-03-01')).toBe('2026-03-01');
    expect(isoDateOf('01/03/2026')).toBe('2026-03-01');
    expect(isoDateOf('1.3.2026')).toBe('2026-03-01');
    expect(isoDateOf('31/02/2026')).toBeNull();
    expect(isoDateOf('13/13/2026')).toBeNull();
    expect(isoDateOf('boh')).toBeNull();
    expect(isoDateOf(undefined)).toBeNull();
  });
});

describe('the same match from another file', () => {
  const rec = (source: MatchRecord['source'], over: Partial<MatchRecord> = {}): MatchRecord => ({
    id: Math.random().toString(36), teamId: 't1', teamName: 'Rossa', opponentName: 'Blu', source, playedOn: '2026-01-10', importedAt: '',
    data: sample('Rossa', 0.6, 0.4, source === 'dvw' ? 12 : 10), ...over,
  });
  it('looks alike: same team, day and opponent, other counts', () => {
    const pdf = rec('referto');
    expect(similarMatch([pdf], rec('dvw'))?.id).toBe(pdf.id);
    expect(similarMatch([pdf], rec('dvw', { playedOn: '2026-01-11' }))).toBeUndefined();
    expect(similarMatch([pdf], rec('dvw', { opponentName: 'Verde' }))).toBeUndefined();
    expect(similarMatch([pdf], rec('dvw', { playedOn: null }))).toBeUndefined();
  });
  it('keeps dvw, then zrv, then the scoresheet', () => {
    expect(SOURCE_RANK.dvw).toBeLessThan(SOURCE_RANK.zrv);
    expect(SOURCE_RANK.zrv).toBeLessThan(SOURCE_RANK.referto);
  });
});

describe('championships of a club', () => {
  const r = (id: string, championship?: string): MatchRecord => ({ id, teamId: 't', teamName: 'Club', opponentName: null, source: 'dvw', playedOn: null, importedAt: '', data: sample('Club', 0.6, 0.4, 10), ...(championship ? { championship } : {}) });
  const all = [r('a', 'Under 17'), r('b', 'Under 17'), r('c', 'Serie C'), r('d')];
  it('keeps every championship apart, the ones with more matches first, and a match without one on its own', () => {
    expect(championshipsOfTeam(all)).toEqual(['Under 17', '', 'Serie C']);
    expect(inChampionships(all, ['Under 17']).map((x) => x.id)).toEqual(['a', 'b']);
    expect(inChampionships(all, ['']).map((x) => x.id)).toEqual(['d']);
    // the coach can put together the championships of the same squad, never all of them by default
    expect(inChampionships(all, ['Under 17', 'Serie C']).map((x) => x.id)).toEqual(['a', 'b', 'c']);
    // nothing chosen: the championship with the most matches, not a sum
    expect(inChampionships(all, undefined).map((x) => x.id)).toEqual(['a', 'b']);
  });
});
