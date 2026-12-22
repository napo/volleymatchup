// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { PRUDENCE_K, teamStatsFromData } from './profile';

describe('prudence', () => {
  it('pulls a rotation with few rallies more toward the average when higher', () => {
    const data = {
      team: { name: 'T' }, source: { app: 'test' },
      rotations: [1, 6, 5, 4, 3, 2].map((p, i) => ({ setterPosition: p, cp: i === 0 ? { rallies: 2, won: 2 } : { rallies: 40, won: 24 }, bp: { rallies: 30, won: 12 } })),
    } as unknown as Parameters<typeof teamStatsFromData>[0];
    const low = teamStatsFromData(data, PRUDENCE_K.low), high = teamStatsFromData(data, PRUDENCE_K.high);
    expect(low.shrinkage).toBe(5);
    expect(high.rotations[0]!.adjCp).toBeLessThan(low.rotations[0]!.adjCp);
    expect(high.rotations[0]!.rawCp).toBe(low.rotations[0]!.rawCp);
  });
});
