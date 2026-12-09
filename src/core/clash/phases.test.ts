// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { ROTATION_INDEXES, nextRotation } from '../rotation/types';
import { PHASES_PER_CYCLE, allStarts, countClashes, phaseSequence, phasesOf, tacticalRows } from './phases';

describe('the 12 phases', () => {
  it('has 72 starts: 6 x 6 x who serves first', () => {
    const starts = allStarts();
    expect(starts).toHaveLength(72);
    expect(new Set(starts.map((s) => `${s.ra0}${s.rb0}${s.aServesFirst}`)).size).toBe(72);
  });

  it('is a cycle of 12 distinct states that returns to the start (all 72 starts)', () => {
    for (const s of allStarts()) {
      const steps = phaseSequence(s.ra0, s.rb0, s.aServesFirst);
      expect(steps).toHaveLength(PHASES_PER_CYCLE);
      expect(new Set(steps.map((p) => `${p.ra}${p.rb}${p.aServes}`)).size).toBe(12);
      expect(steps.map((p) => p.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
      // One more step would start the cycle again.
      const last = steps[11]!;
      const back = last.aServes ? { ra: last.ra, rb: nextRotation(last.rb) } : { ra: nextRotation(last.ra), rb: last.rb };
      expect(back).toEqual({ ra: s.ra0, rb: s.rb0 });
    }
  });

  it('alternates who serves and rotates only the team that wins the side-out', () => {
    for (const s of allStarts()) {
      const steps = phaseSequence(s.ra0, s.rb0, s.aServesFirst);
      for (let i = 1; i < 12; i += 1) {
        const prev = steps[i - 1]!;
        const step = steps[i]!;
        expect(step.aServes).toBe(!prev.aServes);
        if (prev.aServes) { expect(step.ra).toBe(prev.ra); expect(step.rb).toBe(nextRotation(prev.rb)); }
        else { expect(step.rb).toBe(prev.rb); expect(step.ra).toBe(nextRotation(prev.ra)); }
      }
    }
  });

  it('does not pair P1 with P1 and so on: the second phase pairs the next rotation of the receiver', () => {
    const steps = phaseSequence(0, 0, true);
    expect(steps[0]).toMatchObject({ ra: 0, rb: 0, aServes: true });
    expect(steps[1]).toMatchObject({ ra: 0, rb: 1, aServes: false });
  });

  it('gives each own rotation exactly one BP and one CP phase, and BP means serving', () => {
    for (const s of allStarts()) {
      const phases = phasesOf(s.ra0, s.rb0, s.aServesFirst);
      for (const r of ROTATION_INDEXES) {
        expect(phases.filter((p) => p.ra === r && p.A.kind === 'BP')).toHaveLength(1);
        expect(phases.filter((p) => p.ra === r && p.A.kind === 'CP')).toHaveLength(1);
        expect(phases.filter((p) => p.rb === r && p.B.kind === 'BP')).toHaveLength(1);
      }
      for (const p of phases) { expect(p.A.kind === 'BP').toBe(p.aServes); expect(p.B.kind === 'BP').toBe(!p.aServes); }
    }
  });

  it('names the slices: B/R plus the setter position', () => {
    const [first, second] = phasesOf(0, 0, true);
    expect([first!.A.code, first!.B.code]).toEqual(['S1', 'R1']);
    expect([second!.A.code, second!.B.code]).toEqual(['R1', 'S6']);
  });

  it('reproduces the example of the brief: P1 against P1, own team serving', () => {
    const rows = tacticalRows(phasesOf(0, 0, true));
    const table = rows.map((r) => [r.bp.A.structure, r.bp.B.structure, r.cp.A.structure, r.cp.B.structure]);
    expect(table).toEqual([
      ['ATT3', 'ATT3', 'ATT3', 'ATT3'], // P1
      ['ATT3', 'ATT3', 'ATT3', 'ATT3'], // P6
      ['ATT3', 'ATT3', 'ATT3', 'ATT2'], // P5
      ['ATT2', 'ATT2', 'ATT2', 'ATT2'], // P4
      ['ATT2', 'ATT2', 'ATT2', 'ATT2'], // P3
      ['ATT2', 'ATT2', 'ATT2', 'ATT3'], // P2
    ]);
  });

  it('counts the four structural configurations over the 12 phases', () => {
    for (const s of allStarts()) {
      const counts = countClashes(phasesOf(s.ra0, s.rb0, s.aServesFirst));
      expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(12);
      // Each rotation of each team appears in 2 phases: ATT3 is 6 of the 12 own phases (3 rotations x 2).
      expect(counts.ATT3_ATT2 + counts.ATT3_ATT3).toBe(6);
      expect(counts.ATT2_ATT2 + counts.ATT2_ATT3).toBe(6);
    }
  });

  it('gives a table row for every own rotation, in rotation order', () => {
    const rows = tacticalRows(phasesOf(2, 4, false));
    expect(rows.map((r) => r.ownRotation)).toEqual([0, 1, 2, 3, 4, 5]);
    for (const row of rows) { expect(row.bp.aServes).toBe(true); expect(row.cp.aServes).toBe(false); }
  });
});
