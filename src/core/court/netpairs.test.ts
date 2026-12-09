// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { netPairs, netSlots } from './netpairs';
import type { CourtPos } from '../rotation/types';

const POS: CourtPos[] = [1, 2, 3, 4, 5, 6];

describe('net slots', () => {
  it('always has three front-row players on 4, 3, 2: outside, middle, setter or opposite', () => {
    for (const sp of POS) {
      const s = netSlots(sp);
      expect(s.map((x) => x.net)).toEqual([4, 3, 2]);
      expect(s[0]!.role).toMatch(/^outside/);
      expect(s[1]!.role).toMatch(/^middle/);
      expect(['setter', 'opposite']).toContain(s[2]!.role);
    }
  });
  it('has the setter at the net exactly when he is in the front row (ATT2)', () => {
    for (const sp of POS) expect(netSlots(sp).some((x) => x.isSetter)).toBe(sp === 2 || sp === 3 || sp === 4);
  });
});

describe('net pairs', () => {
  it('pairs 4 with 2, 3 with 3, 2 with 4', () => {
    const p = netPairs(1, 1);
    expect(p.map((x) => [x.netA, x.netB])).toEqual([[4, 2], [3, 3], [2, 4]]);
  });
  it('flags setter against hitter and setter against setter without judging', () => {
    const p = netPairs(2, 4); // both setters in the front row, both on the net in 2
    expect(p[1]!.setterVsHitter || p[2]!.setterVsHitter || p[0]!.setterVsHitter).toBe(true);
    // A setter in 2 meets B outside in 4 position? A net 2 faces B net 4: B outside. Setter vs hitter.
    expect(p.find((x) => x.netA === 2)!.setterVsHitter).toBe(true);
    expect(netPairs(2, 1).filter((x) => x.setterVsHitter)).toHaveLength(1);
    expect(netPairs(1, 1).filter((x) => x.setterVsHitter)).toHaveLength(0);
  });
});
