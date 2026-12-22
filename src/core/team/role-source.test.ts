// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later

import { describe, expect, it } from 'vitest';
import type { Role } from '../roles';
import { migrateRoleNote, reGuessablePlayers, roleSourceOf, setByCoach, withGuessedRoles } from './role-source';
import { newPlayer, type Player } from './team';

const p = (jersey: number, role: Role, roleSource?: Player['roleSource']): Player => ({ ...newPlayer(jersey, role), ...(roleSource ? { roleSource } : {}) });

describe('where a role comes from', () => {
  const guessed = new Map<string, Role>([['5', 'middle1'], ['7', 'opposite'], ['9', 'setter']]);
  it('a new deduction changes only the roles deduced or to check', () => {
    const players = [p(5, 'outside1', 'deduced'), p(7, 'outside1', 'to-check'), p(9, 'outside1', 'coach')];
    expect(reGuessablePlayers(players, guessed).map((x) => x.jersey)).toEqual([5, 7]);
    const next = withGuessedRoles(players, guessed);
    expect(next.map((x) => [x.role, x.roleSource])).toEqual([['middle1', 'deduced'], ['opposite', 'deduced'], ['outside1', 'coach']]);
  });
  it('a correction of the coach survives a new import, whatever the note says', () => {
    const corrected = setByCoach(p(5, 'outside1', 'deduced'), 'outside2');
    expect(withGuessedRoles([{ ...corrected, notes: 'anything' }], guessed)[0]!.role).toBe('outside2');
  });
  it('players saved before the field are the coach\'s', () => {
    expect(roleSourceOf(p(5, 'outside1'))).toBe('coach');
    expect(reGuessablePlayers([p(5, 'outside1')], guessed)).toEqual([]);
  });
  it('the old notes in any language become the source', () => {
    const texts = { deduced: ['dedotto', 'deduced'], toCheck: ['da controllare', 'to check'] };
    expect(migrateRoleNote({ ...p(5, 'outside1'), notes: 'deduced' }, texts)).toMatchObject({ notes: '', roleSource: 'deduced' });
    expect(migrateRoleNote({ ...p(5, 'outside1'), notes: 'da controllare' }, texts)).toMatchObject({ notes: '', roleSource: 'to-check' });
    expect(migrateRoleNote({ ...p(5, 'outside1'), notes: 'battuta float' }, texts)).toMatchObject({ notes: 'battuta float' });
    expect(migrateRoleNote({ ...p(5, 'outside1', 'coach'), notes: 'deduced' }, texts).roleSource).toBe('coach');
  });
});

describe('playing systems as stored', () => {
  it('keeps 4-2 and 6-2 apart, anything else is 5-1', async () => {
    const { playingSystemOf } = await import('./team');
    expect(['5-1', '4-2', '6-2', 'x', undefined].map(playingSystemOf)).toEqual(['5-1', '4-2', '6-2', '5-1', '5-1']);
  });
});
