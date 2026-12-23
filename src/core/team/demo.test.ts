// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { ROTATING_ROLES, courtPositionOfRole } from '../roles';
import { demoSetup } from './demo';
import { lineupIssues } from './team';

describe('demo squads (Hollywood Blockers against Melodic Spikers)', () => {
  const { teams, lineups } = demoSetup();
  it('has the two teams, marked as demo, with the numbers of the OpenVolleyScout demo match', () => {
    expect(teams.map((t) => t.name)).toEqual(['Hollywood Blockers', 'Melodic Spikers']);
    expect(teams.every((t) => t.demo === true)).toBe(true);
    // the team note is the coach's own field: the provenance is in docs/credits.md and the screen says "demo data" in the language in use
    expect(teams.every((t) => t.notes === '')).toBe(true);
    expect(teams[0]!.players.map((p) => p.jersey)).toEqual([4, 5, 6, 7, 10, 11, 12, 13, 14, 15, 16, 17, 18, 23]);
    expect(teams[1]!.players.map((p) => p.jersey)).toEqual([1, 4, 6, 7, 9, 10, 11, 14, 15, 16, 17, 18, 19, 20]);
  });
  it('has valid lineups of set 1, without issues, with the setter in position 1', () => {
    lineups.forEach((l, i) => {
      expect(l.setterPosition).toBe(1);
      expect(lineupIssues(teams[i]!, l).filter((x) => x.kind !== 'duplicateJersey')).toEqual([]);
    });
  });
  it('puts the starters where the match file puts them: setter in 1, then the outside hitter in 2, the middle in 3, the opposite in 4, the outside hitter in 5, the middle in 6', () => {
    const byJersey = (ti: number, role: (typeof ROTATING_ROLES)[number]) => teams[ti]!.players.find((p) => p.id === lineups[ti]!.assignment[role])!.jersey;
    // Hollywood Blockers: 10 S, 4 OH, 14 MB, 17 O, 12 OH, 13 MB. Melodic Spikers: 14, 1, 19, 11, 4, 18.
    expect([1, 2, 3, 4, 5, 6].map((pos) => byJersey(0, ROTATING_ROLES.find((r) => courtPositionOfRole(r, 1) === pos)!))).toEqual([10, 4, 14, 17, 12, 13]);
    expect([1, 2, 3, 4, 5, 6].map((pos) => byJersey(1, ROTATING_ROLES.find((r) => courtPositionOfRole(r, 1) === pos)!))).toEqual([14, 1, 19, 11, 4, 18]);
  });
  it('has a libero and ids that do not change from one load to the next', () => {
    expect(lineups.map((l) => Boolean(l.assignment.libero))).toEqual([true, true]);
    expect(demoSetup().teams.map((t) => t.id)).toEqual(teams.map((t) => t.id));
    expect(demoSetup().teams[0]!.players.map((p) => p.id)).toEqual(teams[0]!.players.map((p) => p.id));
  });
  it('has no duplicate player id and no em dash', () => {
    for (const t of teams) { expect(new Set(t.players.map((p) => p.id)).size).toBe(t.players.length); expect(JSON.stringify(t)).not.toContain(String.fromCharCode(0x2014)); }
  });
});
