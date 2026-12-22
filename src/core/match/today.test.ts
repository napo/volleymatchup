// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { firstPhaseOf, isFinishedScore, isOver, newTodayMatch, nextFirstServe, nextSetNumber, oppStarts, sanitizeToday, setsWon, sufferedRotations, targetOf, withSet, withoutLastSet } from './today';

const base = () => newTodayMatch('m1', '2026-12-22', { id: 'a', name: 'Melodic Spikers' }, { id: 'b', name: 'Hollywood Blockers' });
const start = (ra0: 0 | 1 | 2 | 3 | 4 | 5, rb0: 0 | 1 | 2 | 3 | 4 | 5, aServesFirst: boolean) => ({ ra0, rb0, aServesFirst });

describe('today match', () => {
  it('records the sets, counts them and knows the tie-break goes to 15', () => {
    let m = base();
    m = withSet(m, { own: 25, opp: 20, start: start(0, 3, true), suffered: [] });
    m = withSet(m, { own: 23, opp: 25, start: start(0, 3, false), suffered: [] });
    expect(setsWon(m)).toEqual({ own: 1, opp: 1 });
    expect(nextSetNumber(m)).toBe(3);
    expect(targetOf(3)).toBe(25);
    expect(targetOf(5)).toBe(15);
    m = withSet(m, { own: 25, opp: 18, start: start(1, 3, true), suffered: [] });
    m = withSet(m, { own: 20, opp: 25, start: start(1, 2, false), suffered: [] });
    expect(nextSetNumber(m)).toBe(5);
    expect(nextFirstServe(m)).toBeNull();
    expect(isOver(m)).toBe(false);
    m = withSet(m, { own: 15, opp: 13, start: start(1, 2, true), suffered: [] });
    expect(isOver(m)).toBe(true);
    expect(withSet(m, { own: 1, opp: 0, start: start(0, 0, true), suffered: [] }).sets).toHaveLength(5);
    expect(oppStarts(m)).toEqual([3, 3, 3, 2, 2]);
  });

  it('checks a finished score, with two points of lead', () => {
    expect(isFinishedScore(25, 23, 1)).toBe(true);
    expect(isFinishedScore(25, 24, 1)).toBe(false);
    expect(isFinishedScore(27, 25, 1)).toBe(true);
    expect(isFinishedScore(28, 25, 1)).toBe(false);
    expect(isFinishedScore(15, 12, 5)).toBe(true);
    expect(isFinishedScore(15, 12, 1)).toBe(false);
  });

  it('alternates who serves first, except in the tie-break', () => {
    const m = withSet(base(), { own: 25, opp: 20, start: start(0, 3, true), suffered: [] });
    expect(nextFirstServe(m)).toBe(false);
    expect(nextFirstServe(base())).toBeNull();
  });

  it('reads the suffered phases as my rotations, once per set, with the sample', () => {
    // Start P1 against their 4, serving: phase 0 is my rotation 0, phase 1 still 0 (I receive after they rotate), phase 3 my rotation 1.
    let m = withSet(base(), { own: 20, opp: 25, start: start(0, 3, true), suffered: [0, 1, 3] });
    m = withSet(m, { own: 25, opp: 22, start: start(0, 3, false), suffered: [0] });
    const r = sufferedRotations(m);
    expect(r.setsPlayed).toBe(2);
    expect(r.rows[0]).toEqual({ rotation: 0, sets: 2 });
    expect(r.rows.find((x) => x.rotation === 1)?.sets).toBe(1);
    expect(firstPhaseOf(start(2, 0, true), 2)).toBe(0);
    expect(firstPhaseOf(start(2, 0, false), 3)).toBeGreaterThan(0);
  });

  it('survives storage and rejects what is not a match; the last set can be undone', () => {
    const m = withSet(base(), { own: 25, opp: 20, start: start(0, 3, true), suffered: [2, 2, 40] });
    expect(m.sets[0]!.suffered).toEqual([2]);
    expect(sanitizeToday(JSON.parse(JSON.stringify(m)))).toEqual(m);
    expect(sanitizeToday({ id: 'x' })).toBeNull();
    expect(sanitizeToday({ id: 'x', sets: [{ own: 1 }] })).toBeNull();
    expect(withoutLastSet(m).sets).toHaveLength(0);
  });
});
