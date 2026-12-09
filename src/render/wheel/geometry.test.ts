// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { allStarts, phaseSequence } from '../../core/clash/phases';
import { SLOTS, WHEEL_SLICES, alignmentOf, hexRadiusAt, pairAtSlot, turnInner } from './geometry';
import { phasePairs } from './scene';

describe('wheel geometry', () => {
  it('lists the slices clockwise as S1 R1 S6 R6 S5 R5 S4 R4 S3 R3 S2 R2, as the paper board', () => {
    expect(WHEEL_SLICES.map((s) => s.code)).toEqual(['S1', 'R1', 'S6', 'R6', 'S5', 'R5', 'S4', 'R4', 'S3', 'R3', 'S2', 'R2']);
    expect(WHEEL_SLICES.map((s) => s.structure)).toEqual(['ATT3', 'ATT3', 'ATT3', 'ATT3', 'ATT3', 'ATT3', 'ATT2', 'ATT2', 'ATT2', 'ATT2', 'ATT2', 'ATT2']);
  });

  it('shows all 12 phases at once for each of the 72 starts: same offset, 12 slots, opposite kinds at every slot', () => {
    for (const start of allStarts()) {
      const alignment = alignmentOf(start);
      expect(alignment.offset % 2).toBe(1);
      expect(new Set(alignment.phaseSlots).size).toBe(SLOTS);
      const steps = phaseSequence(start.ra0, start.rb0, start.aServesFirst);
      steps.forEach((step, index) => {
        const { outer, inner } = pairAtSlot(alignment.phaseSlots[index]!, alignment.offset);
        // The inner hexagon is our team, the outer one the opponent.
        expect(inner.rotation).toBe(step.ra);
        expect(outer.rotation).toBe(step.rb);
        expect(inner.kind).toBe(step.aServes ? 'S' : 'R');
        expect(outer.kind).toBe(step.aServes ? 'R' : 'S');
      });
      // Any slot, phase or not, pairs a B with an R.
      for (let slot = 0; slot < SLOTS; slot += 1) {
        const pair = pairAtSlot(slot, alignment.offset);
        expect(pair.inner.kind).not.toBe(pair.outer.kind);
      }
    }
  });

  it('puts the start phase where the brief example says: own S1 over opponent R1', () => {
    const pairs = phasePairs({ ra0: 0, rb0: 0, aServesFirst: true });
    expect(pairs[0]).toMatchObject({ own: 'S1', opponent: 'R1' });
    expect(pairs[1]).toMatchObject({ own: 'R1', opponent: 'S6' });
  });

  it('keeps the pairs of the digital wheel equal to the phase sequence of the engine (text pairs)', () => {
    for (const start of allStarts()) {
      const steps = phaseSequence(start.ra0, start.rb0, start.aServesFirst);
      const pairs = phasePairs(start);
      steps.forEach((step, i) => {
        expect(pairs[i]!.own[0]).toBe(step.aServes ? 'S' : 'R');
        expect(pairs[i]!.opponent[0]).toBe(step.aServes ? 'R' : 'S');
      });
    }
  });

  it('turns the inner hexagon by 60 degrees (2 slots) for each rotation of our start', () => {
    const base = { ra0: 2 as const, rb0: 3 as const, aServesFirst: true };
    const a = alignmentOf(base).offset;
    const b = alignmentOf(turnInner(base, 1)).offset;
    expect((b - a + 12) % 12).toBe(2);
    expect(alignmentOf(turnInner(base, 6)).offset).toBe(a);
  });

  it('measures the hexagon boundary: apothem at the edge midpoints, circumradius at the vertices', () => {
    expect(hexRadiusAt(0, 90)).toBeCloseTo(77.942, 2);
    expect(hexRadiusAt(30, 90)).toBeCloseTo(90, 5);
    expect(hexRadiusAt(60, 90)).toBeCloseTo(77.942, 2);
    expect(hexRadiusAt(90, 90)).toBeCloseTo(90, 5);
  });
});
