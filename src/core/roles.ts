// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Roles of the 5-1 system and where each role stands for a given setter position.
// Role ids are language-neutral: labels come from the i18n messages.
// Provenance: the role orders are the OpenVolleyScout sequences (ROLE_ORDER_SEQUENCES.PSC and
// .PCS, commit 9afb5997, same author); the offset arithmetic is rewritten here. In the Italian
// nomenclature S is the schiacciatore (outside hitter) and C the centrale (middle blocker):
// PSC puts the outside next to the setter, PCS puts the middle there. The number 1 is the
// player next to the setter, the number 2 the one facing him in the pair.

import type { CourtPos, NetPosition, RoleGroup } from './rotation/types';

export type Role = 'setter' | 'opposite' | 'outside1' | 'outside2' | 'middle1' | 'middle2' | 'libero';

/** The six roles that rotate (the libero is not part of the six). */
export const ROTATING_ROLES: readonly Exclude<Role, 'libero'>[] = ['setter', 'outside1', 'middle2', 'opposite', 'outside2', 'middle1'];
export const ALL_ROLES: readonly Role[] = [...ROTATING_ROLES, 'libero'];

/** The order of the six around the court, named by the roles that follow the setter. */
export type RoleSequence = 'PSC' | 'PCS';

/** Roles at court positions 1..6 when the setter is in position 1, by sequence. */
export const ROLE_SEQUENCES: Record<RoleSequence, readonly Exclude<Role, 'libero'>[]> = {
  PSC: ROTATING_ROLES,
  PCS: ['setter', 'middle1', 'outside2', 'opposite', 'middle2', 'outside1'],
};

/** The sequence of a lineup, PSC when it does not say (lineups saved before sequences existed). */
export const sequenceOf = (lineup: { sequence?: RoleSequence } | null | undefined): RoleSequence =>
  lineup?.sequence === 'PCS' ? 'PCS' : 'PSC';

/**
 * The roles of a roster: the role only, without 1 or 2 (which outside or middle stands next to the setter changes from match to
 * match and is chosen in each lineup). An outside is stored as outside1 and a middle as middle1.
 */
export type RosterRole = 'setter' | 'opposite' | 'outside1' | 'middle1' | 'libero';
export const ROSTER_ROLES: readonly RosterRole[] = ['setter', 'opposite', 'outside1', 'middle1', 'libero'];
export const rosterRole = (role: Role): RosterRole => (role === 'outside2' ? 'outside1' : role === 'middle2' ? 'middle1' : role);

export const roleGroup = (role: Role): RoleGroup =>
  role === 'setter' ? 'setter' : role === 'opposite' ? 'opposite' : role === 'libero' ? 'libero' : role.startsWith('outside') ? 'outside' : 'middle';

/** Court position (rotation position, 1..6) of a rotating role, for a setter in `setterPosition`. */
export function courtPositionOfRole(role: Exclude<Role, 'libero'>, setterPosition: CourtPos, sequence: RoleSequence = 'PSC'): CourtPos {
  const index = ROLE_SEQUENCES[sequence].indexOf(role);
  const turns = (1 - setterPosition + 6) % 6; // rotations done since the setter was in 1
  return ((((index - turns) % 6) + 6) % 6 + 1) as CourtPos;
}

/** Role that stands in a court position (rotation position), for a setter in `setterPosition`. */
export function roleAtPosition(position: CourtPos, setterPosition: CourtPos, sequence: RoleSequence = 'PSC'): Exclude<Role, 'libero'> {
  const turns = (1 - setterPosition + 6) % 6;
  return ROLE_SEQUENCES[sequence][(position - 1 + turns) % 6] as Exclude<Role, 'libero'>;
}

/** Roles in the front row for a setter in `setterPosition`, in rotation positions 4, 3, 2 (the libero never plays there). */
export function frontRowRoles(setterPosition: CourtPos, sequence: RoleSequence = 'PSC'): Exclude<Role, 'libero'>[] {
  return ([4, 3, 2] as const).map((position) => roleAtPosition(position, setterPosition, sequence));
}

/** Where a front-row role goes at the net after the exchange (4 outside, 3 middle, 2 opposite or setter). */
export function netPositionOfRole(role: Role): NetPosition | null {
  const g = roleGroup(role);
  return g === 'outside' ? 4 : g === 'middle' ? 3 : g === 'opposite' || g === 'setter' ? 2 : null;
}
