// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Where the role of a player comes from. Only a role deduced from the files (or still to check) can be proposed again after a
// new import or a new sequence; a role the coach set or confirmed is never changed by a deduction. Players saved before this
// field existed carry no source: they count as the coach's, unless their note is one of the old texts of the deduction.

import { rosterRole, type Role } from '../roles';
import type { Player } from './team';

export type RoleSource = 'coach' | 'deduced' | 'to-check';

export const roleSourceOf = (p: Pick<Player, 'roleSource'>): RoleSource => p.roleSource ?? 'coach';

/** The players whose role a new deduction would change: deduced or to check, with a different deduced role. */
export function reGuessablePlayers(players: readonly Player[], guessed: ReadonlyMap<string, Role>): Player[] {
  return players.filter((p) => {
    if (roleSourceOf(p) === 'coach') return false;
    const g = guessed.get(String(p.jersey));
    return g !== undefined && rosterRole(g) !== rosterRole(p.role);
  });
}

/** The roster with the new deductions applied to the players that can take them. */
export function withGuessedRoles(players: readonly Player[], guessed: ReadonlyMap<string, Role>): Player[] {
  const change = new Set(reGuessablePlayers(players, guessed).map((p) => p.id));
  return players.map((p) => (change.has(p.id) ? { ...p, role: rosterRole(guessed.get(String(p.jersey))!), roleSource: 'deduced' as const } : p));
}

/** A role set by hand: it becomes the coach's. */
export const setByCoach = (p: Player, role: Role): Player => ({ ...p, role, roleSource: 'coach' });

/**
 * Players saved when the source was written in the note (the localized texts of the deduction): the source becomes a field and
 * the note is emptied. `texts` holds those texts in every language. Players with a source, or another note, are left as they are.
 */
export function migrateRoleNote(p: Player, texts: { deduced: readonly string[]; toCheck: readonly string[] }): Player {
  if (p.roleSource !== undefined) return p;
  if (texts.deduced.includes(p.notes)) return { ...p, notes: '', roleSource: 'deduced' };
  if (texts.toCheck.includes(p.notes)) return { ...p, notes: '', roleSource: 'to-check' };
  return p;
}
