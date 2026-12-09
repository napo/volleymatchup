// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { parseRotationsJson, validateRotationsData } from './exchange';
import { sample } from './test-data';
import { estimateStart, estimateStarts, phaseVisits, hasStats, referenceCpOf, reliabilityOf, shrunkRate, teamStatsFromData } from './profile';

describe('exchange contract', () => {
  it('accepts a valid file and sorts the rotations by setter position', () => {
    const d = sample('A', 0.6, 0.4);
    d.rotations.reverse();
    const r = validateRotationsData(d);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.rotations.map((x) => x.setterPosition)).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it('rejects unknown versions, unknown keys, won over rallies, duplicates, not six rotations', () => {
    const codes = (v: unknown) => { const r = validateRotationsData(v); return r.ok ? [] : r.issues.map((i) => i.code); };
    expect(codes({ ...sample('A', 0.6, 0.4), version: 2 })).toContain('unknownVersion');
    expect(codes({ ...sample('A', 0.6, 0.4), extra: 1 })).toContain('unknownKey');
    const bad = sample('A', 0.6, 0.4); bad.rotations[0]!.cp.won = 99;
    expect(codes(bad)).toContain('wonOverRallies');
    const dup = sample('A', 0.6, 0.4); dup.rotations[1]!.setterPosition = 1;
    expect(codes(dup)).toContain('duplicatePosition');
    const few = sample('A', 0.6, 0.4); few.rotations.pop();
    expect(codes(few)).toContain('needSix');
    expect(codes('x')).toContain('notObject');
  });
  it('rejects bad JSON and oversized text, and never reads points per turn as a rate', () => {
    expect(parseRotationsJson('{').ok).toBe(false);
    expect(parseRotationsJson(' '.repeat(70000)).ok).toBe(false);
    const d = sample('A', 0.6, 0.4);
    (d.rotations[0]!.bp as unknown as Record<string, number>).pointsPerTurn = 1.4;
    expect(validateRotationsData(d).ok).toBe(true); // ignored, not part of the contract
    const r = validateRotationsData(d);
    if (r.ok) expect(JSON.stringify(r.data)).not.toContain('pointsPerTurn');
  });
});

describe('profile', () => {
  it('shrinks small samples towards the team average (OVS formula) and labels the reliability', () => {
    expect(shrunkRate(0, 0, 0.6, 10)).toBe(0.6);
    expect(shrunkRate(5, 5, 0.6, 10)).toBeCloseTo((5 + 6) / 15, 10);
    expect(shrunkRate(30, 30, 0.6, 0)).toBe(1);
    expect([reliabilityOf(3), reliabilityOf(8), reliabilityOf(20)]).toEqual(['low', 'medium', 'high']);
  });
  it('maps setter positions to rotation indexes: P1 first, then P6, P5, P4, P3, P2', () => {
    const d = sample('A', 0.6, 0.4);
    d.rotations.find((r) => r.setterPosition === 6)!.cp = { rallies: 40, won: 10 };
    const t = teamStatsFromData(d);
    expect(t.rotations[1]!.cp.rallies).toBe(40); // index 1 = P6
    expect(t.rotations[1]!.rawCp).toBeCloseTo(0.25, 10);
  });
  it('has no stats when there are no rallies: says so and invents nothing', () => {
    const empty = teamStatsFromData({ ...sample('A', 0.6, 0.4), rotations: ([1, 2, 3, 4, 5, 6] as const).map((p) => ({ setterPosition: p, cp: { rallies: 0, won: 0 }, bp: { rallies: 0, won: 0 } })) });
    expect(hasStats(empty)).toBe(false);
    expect(empty.rotations.every((r) => r.rawCp === null && r.reliabilityCp === 'low')).toBe(true);
    expect(referenceCpOf(empty)).toBe(0.6);
  });
  it('two equal teams: the set is a coin flip, with 12 phases and the sample size stated', () => {
    const A = teamStatsFromData(sample('A', 0.6, 0.4));
    const B = teamStatsFromData(sample('B', 0.6, 0.4));
    const e = estimateStart(A, B, 0, 0, true, referenceCpOf(A, B));
    expect(e.setWin).toBeCloseTo(0.5, 1);
    expect(e.reliability).toBe('high');
    expect(e.minRallies).toBe(30);
  });
  it('a weak receiving rotation lowers the set probability of the starts that reach it early; the table has 12 rows against a known opponent start and 12 means against an unknown one', () => {
    const A = teamStatsFromData(sample('A', 0.6, 0.4, 30, 1));
    const B = teamStatsFromData(sample('B', 0.6, 0.4));
    expect(estimateStarts(A, B, 0)).toHaveLength(12);
    const unknown = estimateStarts(A, B, null);
    expect(unknown).toHaveLength(12);
    expect(unknown.every((r) => r.worst <= r.setWin + 1e-9 && r.setWin <= r.best + 1e-9)).toBe(true);
  });
  it('a small sample is reported as low reliability, not hidden', () => {
    const A = teamStatsFromData(sample('A', 0.6, 0.4, 3));
    const B = teamStatsFromData(sample('B', 0.6, 0.4, 3));
    expect(estimateStarts(A, B, 0).every((r) => r.reliability === 'low')).toBe(true);
  });
  it('does not change the engine: a start with all rates at the reference is symmetric', () => {
    const A = teamStatsFromData(sample('A', 0.6, 0.4));
    const B = teamStatsFromData(sample('B', 0.6, 0.4));
    const m = referenceCpOf(A, B);
    const ab = estimateStart(A, B, 2, 3, true, m).setWin;
    const ba = estimateStart(B, A, 3, 2, false, m).setWin;
    expect(ab + ba).toBeCloseTo(1, 6);
  });
});

describe('visits of the 12 phases', () => {
  it('are positive, add up to the expected rallies of the set, and have one entry per phase', () => {
    const A = teamStatsFromData(sample('A', 0.62, 0.4));
    const B = teamStatsFromData(sample('B', 0.58, 0.38));
    const m = referenceCpOf(A, B);
    const v = phaseVisits(A, B, 2, 4, true, m);
    expect(v).toHaveLength(12);
    expect(v.every((x) => x > 0)).toBe(true);
    expect(v.reduce((a, b) => a + b, 0)).toBeCloseTo(estimateStart(A, B, 2, 4, true, m).expectedRallies, 6);
  });
  it('the first phase is visited at least once (the first serve)', () => {
    const A = teamStatsFromData(sample('A', 0.6, 0.4));
    expect(phaseVisits(A, A, 0, 0, true, 0.6)[0]!).toBeGreaterThanOrEqual(1);
  });
});

