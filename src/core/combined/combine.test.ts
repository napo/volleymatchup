// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import type { StartRow } from '../stats/profile';
import type { Candidate } from '../tactics/evaluate';
import { combine, ranksOf, sortBy } from './combine';

const cand = (ra0: number, aServesFirst: boolean, score: number | null, allowed = true): Candidate => ({
  ra0: ra0 as Candidate['ra0'], aServesFirst, evals: [], score, worst: score === null ? null : score - 5, best: score === null ? null : score + 5,
  allowed, mandatoryFailures: allowed ? 0 : 1, fractions: [], metIn: [], nonDominated: false,
});
const stat = (ra0: number, aServesFirst: boolean, setWin: number): StartRow => ({ ra0: ra0 as StartRow['ra0'], aServesFirst, setWin, worst: setWin - 0.05, best: setWin + 0.05, reliability: 'high', minRallies: 30 });
const first = (rows: ReturnType<typeof sortBy>) => `${rows[0]!.ra0}-${rows[0]!.aServesFirst}`;

// four starts where tactics and statistics disagree
const C = [cand(0, true, 80), cand(1, true, 60), cand(2, true, 40), cand(3, true, 20)];
const S = [stat(0, true, 0.45), stat(1, true, 0.5), stat(2, true, 0.6), stat(3, true, 0.52)];

describe('combine', () => {
  it('keeps the two raw axes apart and rescales each over the starts', () => {
    const rows = combine(C, S);
    expect(rows[0]!.tactical).toBe(80);
    expect(rows[0]!.statWin).toBe(0.45);
    expect(rows[0]!.values.tactics).toBe(1);
    expect(rows[3]!.values.tactics).toBe(0);
    expect(rows[2]!.values.stats).toBe(1);
    expect(rows[0]!.values.stats).toBe(0);
  });
  it('the criteria can name different starts: tactics, statistics and a compromise', () => {
    const rows = combine(C, S);
    expect(first(sortBy(rows, 'tactics'))).toBe('0-true');
    expect(first(sortBy(rows, 'stats'))).toBe('2-true');
    // tactical 0.5 + stats ... the compromise is neither extreme here
    const best = sortBy(rows, 'compromise')[0]!;
    expect(['1-true', '2-true']).toContain(`${best.ra0}-${best.aServesFirst}`);
  });
  it('weights move the compromise: all on tactics gives the tactical order, all on statistics the statistical one', () => {
    expect(first(sortBy(combine(C, S, { tactics: 1, stats: 0 }), 'compromise'))).toBe('0-true');
    expect(first(sortBy(combine(C, S, { tactics: 0, stats: 1 }), 'compromise'))).toBe('2-true');
  });
  it('a start that misses a must stays at the bottom for every criterion, even when it is the best on the numbers', () => {
    const rows = combine([cand(0, true, 99, false), ...C.slice(1)], [stat(0, true, 0.9), ...S.slice(1)]);
    for (const c of ['tactics', 'stats', 'compromise', 'robust'] as const) {
      const sorted = sortBy(rows, c);
      expect(sorted.at(-1)!.allowed).toBe(false);
      expect(sorted.at(-1)!.ra0).toBe(0);
    }
  });
  it('without data the statistical criteria are unavailable, and nothing is invented', () => {
    const rows = combine(C, null);
    expect(rows.every((r) => r.statWin === null && r.values.stats === null && r.values.compromise === null && r.values.robust === null)).toBe(true);
    expect(rows.every((r) => r.values.tactics !== null)).toBe(true);
    expect(rows.every((r) => r.nonDominated === null)).toBe(true);
  });
  it('without requests the tactical criteria are unavailable', () => {
    const rows = combine(C, S, undefined, false);
    expect(rows.every((r) => r.tactical === null && r.values.tactics === null && r.values.compromise === null)).toBe(true);
    expect(first(sortBy(rows, 'stats'))).toBe('2-true');
  });
  it('an axis that does not tell the starts apart counts the same for all', () => {
    const rows = combine(C, S.map((s) => ({ ...s, setWin: 0.5 })));
    expect(rows.every((r) => r.values.stats === 0.5)).toBe(true);
  });
  it('marks the non-dominated starts on both axes', () => {
    const rows = combine(C, S);
    const nd = (n: number) => rows.find((r) => r.ra0 === n)!.nonDominated;
    expect([nd(0), nd(1), nd(2), nd(3)]).toEqual([true, true, true, false]); // 3 is beaten by 2 on both axes? 20 < 40 and 0.52 < 0.6
  });
  it('robust uses the worst case over the opponent starts', () => {
    const rows = combine([cand(0, true, 70), cand(1, true, 70)], [{ ...stat(0, true, 0.55), worst: 0.3 }, { ...stat(1, true, 0.5), worst: 0.48 }]);
    expect(first(sortBy(rows, 'stats'))).toBe('0-true');
    expect(first(sortBy(rows, 'robust'))).toBe('1-true');
  });
  it('says where a start stands for each criterion, with ties sharing the rank', () => {
    const rows = combine(C, S);
    const r = ranksOf(rows, { ra0: 0, aServesFirst: true });
    expect(r.find((x) => x.criterion === 'tactics')!.rank).toBe(1);
    expect(r.find((x) => x.criterion === 'stats')!.rank).toBe(4);
    expect(r.find((x) => x.criterion === 'stats')!.of).toBe(4);
  });

  it('the personal criterion uses the coach weights, and a weight of 0 does not need that axis', () => {
    const cands = [cand(0, true, 90), cand(1, true, 40)];
    const own = combine(cands, null, undefined, true, { tactics: 1, stats: 0 });
    expect(own.map((r) => r.values.personal)).toEqual([1, 0]);
    const needsData = combine(cands, null, undefined, true, { tactics: 1, stats: 1 });
    expect(needsData.every((r) => r.values.personal === null)).toBe(true);
    expect(combine(cands, null, undefined, true).every((r) => r.values.personal === null)).toBe(true);
  });
});
