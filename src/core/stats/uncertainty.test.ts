// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { referenceCpOf, teamStatsFromData, estimateStart } from './profile';
import { sample } from './test-data';
import { beta, gamma, sampleTeam, seededRng, setWinUncertainty } from './uncertainty';

describe('random draws', () => {
  it('are reproducible with the same seed and differ with another', () => {
    const a = seededRng(1), b = seededRng(1), c = seededRng(2);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(a()).not.toBe(c());
  });
  it('gamma and beta have the right mean (large sample)', () => {
    const rng = seededRng(7);
    const g = Array.from({ length: 4000 }, () => gamma(3, rng));
    expect(g.reduce((x, y) => x + y, 0) / g.length).toBeCloseTo(3, 0);
    const small = Array.from({ length: 4000 }, () => gamma(0.5, rng));
    expect(small.reduce((x, y) => x + y, 0) / small.length).toBeCloseTo(0.5, 1);
    const b = Array.from({ length: 4000 }, () => beta(6, 4, rng));
    expect(b.reduce((x, y) => x + y, 0) / b.length).toBeCloseTo(0.6, 1);
    expect(b.every((x) => x > 0 && x < 1)).toBe(true);
  });
  it('the mean of a sampled rate is the shrunk rate the engine uses', () => {
    const t = teamStatsFromData(sample('A', 0.6, 0.4, 12));
    const rng = seededRng(3);
    const draws = Array.from({ length: 3000 }, () => sampleTeam(t, rng).rot[0]!.cp);
    expect(draws.reduce((a, b) => a + b, 0) / draws.length).toBeCloseTo(t.rotations[0]!.adjCp, 1);
  });
});

describe('uncertainty of the set win probability', () => {
  const A = teamStatsFromData(sample('A', 0.62, 0.4, 25));
  const B = teamStatsFromData(sample('B', 0.58, 0.38, 25));
  const m = referenceCpOf(A, B);
  const s = (ra0: 0 | 1 | 2 | 3 | 4 | 5) => ({ ra0, aServesFirst: true });

  it('is reproducible, ordered, and centred near the point estimate', () => {
    const r1 = setWinUncertainty(A, B, [s(0)], 0, m, 60);
    const r2 = setWinUncertainty(A, B, [s(0)], 0, m, 60);
    expect(r1).toEqual(r2);
    const sp = r1.spreads[0]!;
    expect(sp.p10).toBeLessThanOrEqual(sp.p50); expect(sp.p50).toBeLessThanOrEqual(sp.p90);
    expect(Math.abs(sp.mean - estimateStart(A, B, 0, 0, true, m).setWin)).toBeLessThan(0.06);
    expect(r1.firstBetter).toBeNull();
  });
  it('a small sample leaves a wider spread than a large one, on the same rates', () => {
    const smallA = teamStatsFromData(sample('A', 0.62, 0.4, 5)), smallB = teamStatsFromData(sample('B', 0.58, 0.38, 5));
    const bigA = teamStatsFromData(sample('A', 0.62, 0.4, 80)), bigB = teamStatsFromData(sample('B', 0.58, 0.38, 80));
    const wide = (a: typeof A, b: typeof B) => { const x = setWinUncertainty(a, b, [s(0)], 0, referenceCpOf(a, b), 60).spreads[0]!; return x.p90 - x.p10; };
    expect(wide(smallA, smallB)).toBeGreaterThan(wide(bigA, bigB));
  });
  it('compares two starts on the same draws: a start compared with itself is better in about none of them, and the shares are coherent', () => {
    const self = setWinUncertainty(A, B, [s(0), s(0)], 0, m, 40);
    expect(self.firstBetter).toBe(0);
    const ab = setWinUncertainty(A, B, [s(0), s(3)], 0, m, 60).firstBetter!;
    const ba = setWinUncertainty(A, B, [s(3), s(0)], 0, m, 60).firstBetter!;
    expect(ab + ba).toBeCloseTo(1, 1);
  });
});
