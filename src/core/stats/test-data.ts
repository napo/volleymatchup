// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import type { MatchupRotationsData } from './exchange';

/** Invented counts, only for tests. */
export const sample = (name: string, cp: number, bp: number, n = 30, weakP: number | null = null): MatchupRotationsData => ({
  format: 'matchup-rotations', version: 1,
  source: { app: 'test', version: '0', exportedAt: '2026-01-01T00:00:00Z' },
  team: { name },
  sample: { matches: 2, sets: 6, rallies: n * 12 },
  rotations: ([1, 2, 3, 4, 5, 6] as const).map((p) => {
    const c = weakP === p ? cp - 0.3 : cp;
    return { setterPosition: p, cp: { rallies: n, won: Math.round(n * c) }, bp: { rallies: n, won: Math.round(n * bp) } };
  }),
});

