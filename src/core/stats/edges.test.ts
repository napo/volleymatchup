// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { phaseSequence } from '../clash/phases';
import { edgeTone, phaseEdges, teamStatsFromData } from './profile';
import { sample } from './test-data';

describe('phaseEdges', () => {
  it('two equal teams are even in every phase', () => {
    const A = teamStatsFromData(sample('A', 0.6, 0.4, 40));
    const e = phaseEdges(A, A, { ra0: 0, rb0: 0, aServesFirst: true });
    expect(e).toHaveLength(12);
    expect(e.every((x) => x.tone === 'even' && !x.lowData)).toBe(true);
  });

  it('a weak receive rotation of the opponent is an advantage for us when it receives, and a strong side-out one is a disadvantage', () => {
    const A = teamStatsFromData(sample('A', 0.6, 0.4, 40));
    const B = teamStatsFromData(sample('B', 0.6, 0.4, 40, 1)); // B receives badly in P1 (index 0)
    const start = { ra0: 0 as const, rb0: 0 as const, aServesFirst: true };
    const e = phaseEdges(A, B, start);
    const steps = phaseSequence(0, 0, true);
    steps.forEach((st, i) => {
      if (st.aServes && st.rb === 0) expect(['advantage', 'strongAdvantage']).toContain(e[i]!.tone);
      if (st.rb !== 0) expect(['advantage', 'strongAdvantage']).not.toContain(e[i]!.tone);
    });
    const strong = teamStatsFromData(sample('C', 0.9, 0.4, 40));
    expect(phaseEdges(A, strong, start).filter((_, i) => steps[i]!.aServes).every((x) => x.tone === 'disadvantage' || x.tone === 'strongDisadvantage')).toBe(true);
  });

  it('flags the phases with little data', () => {
    const A = teamStatsFromData(sample('A', 0.6, 0.4, 5));
    expect(phaseEdges(A, A, { ra0: 0, rb0: 3, aServesFirst: false }).every((x) => x.lowData && x.minRallies === 5)).toBe(true);
  });

  it('has five steps: strong only from 10 points and with enough data, even in the middle', () => {
    expect(edgeTone(0.12, false)).toBe('strongAdvantage');
    expect(edgeTone(0.12, true)).toBe('advantage');
    expect(edgeTone(0.07, false)).toBe('advantage');
    expect(edgeTone(0.02, false)).toBe('even');
    expect(edgeTone(-0.07, false)).toBe('disadvantage');
    expect(edgeTone(-0.15, false)).toBe('strongDisadvantage');
    expect(edgeTone(-0.15, true)).toBe('disadvantage');
  });
});
