// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { lineupFromRoster, newPlayer, newTeam } from './team';

describe('a lineup from a roster that says only the role', () => {
  it('puts the first two outsides in S1 and S2 and the first two middles in C1 and C2', () => {
    const team = { ...newTeam('T'), players: [newPlayer(1, 'setter'), newPlayer(2, 'outside1'), newPlayer(3, 'outside1'), newPlayer(4, 'middle1'), newPlayer(5, 'middle1'), newPlayer(6, 'opposite'), newPlayer(7, 'libero')] };
    const l = lineupFromRoster(team, 'Set 1');
    const jersey = (id?: string) => team.players.find((p) => p.id === id)?.jersey;
    expect([l.assignment.outside1, l.assignment.outside2, l.assignment.middle1, l.assignment.middle2].map(jersey)).toEqual([2, 3, 4, 5]);
    expect(jersey(l.assignment.libero)).toBe(7);
  });
  it('with the six read from the files, follows the real order around the court and where the setter starts', () => {
    const players = [newPlayer(1, 'middle1'), newPlayer(5, 'middle1'), newPlayer(11, 'outside1'), newPlayer(12, 'opposite'), newPlayer(14, 'outside1'), newPlayer(17, 'setter'), newPlayer(18, 'middle1'), newPlayer(3, 'libero')];
    const team = { ...newTeam('T'), players, fileLineup: { byRole: { setter: '17', outside1: '11', middle2: '18', opposite: '12', outside2: '14', middle1: '1' }, setterPosition: 3 as const } };
    const l = lineupFromRoster(team, 'Set 1');
    const jersey = (id?: string) => team.players.find((p) => p.id === id)?.jersey;
    expect([l.assignment.setter, l.assignment.outside1, l.assignment.middle2, l.assignment.opposite, l.assignment.outside2, l.assignment.middle1, l.assignment.libero].map(jersey)).toEqual([17, 11, 18, 12, 14, 1, 3]);
    expect(l.setterPosition).toBe(3);
  });
});
