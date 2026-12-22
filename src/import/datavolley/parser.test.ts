// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseDataVolleyFile } from './parser';

// The parser alone, on the fictitious demo file of OpenVolleyScout: what the adapters rely on.
const bytes = new Uint8Array(readFileSync(new URL('./fixtures/demo-hollywood-blockers-melodic-spikers.dvw', import.meta.url)));
const match = parseDataVolleyFile(bytes);

describe('Data Volley parser', () => {
  it('reads both teams, home and away', () => {
    expect(match.teams.map((t) => [t.side, t.name])).toEqual([['home', 'Melodic Spikers'], ['away', 'Hollywood Blockers']]);
  });

  it('reads the three sets played with their scores', () => {
    const played = match.sets.filter((s) => s.played);
    expect(played).toHaveLength(3);
    expect(played.map((s) => s.score && Math.max(s.score.home, s.score.away))).toEqual([25, 25, 30]);
  });

  it('reads the players of each team with a jersey number, and marks the liberos', () => {
    for (const side of ['home', 'away'] as const) {
      const players = match.players.filter((p) => p.side === side);
      expect(players.length).toBeGreaterThanOrEqual(6);
      expect(players.every((p) => Number.isInteger(p.jerseyNumber))).toBe(true);
      expect(players.some((p) => p.isLibero)).toBe(true);
    }
  });

  it('reads the scout rows and does not fail on the demo file', () => {
    expect(match.scoutRows.length).toBeGreaterThan(100);
    expect(match.actions.length).toBeGreaterThan(0);
  });

  it('rejects text that is not a Data Volley file with warnings, not with a crash', () => {
    const empty = parseDataVolleyFile('not a dvw file');
    expect(empty.sets.filter((s) => s.played)).toHaveLength(0);
  });
});
