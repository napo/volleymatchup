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

import { FRONT_ROW_POSITIONS, netPositionOfGroup, type AttackSystem, type CourtPos, type NetPosition, type RoleGroup } from './rotation/types';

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

/**
 * Roles in the front row for a setter in `setterPosition`, in rotation positions 4, 3, 2 (the libero never plays there). In a 4-2 and
 * in a 6-2 the player in diagonal with the setter is the second setter, not an opposite: `setterPosition` is the one of the first.
 */
export function frontRowRoles(setterPosition: CourtPos, sequence: RoleSequence = 'PSC', system: AttackSystem = '5-1'): Exclude<Role, 'libero'>[] {
  return ([4, 3, 2] as const).map((position) => playedRole(roleAtPosition(position, setterPosition, sequence), system) as Exclude<Role, 'libero'>);
}

/** In diagonal: the setter and the opposite (the second setter in a 4-2 and a 6-2), the two outsides, the two middles. */
export const DIAGONAL_ROLE: Record<Exclude<Role, 'libero'>, Exclude<Role, 'libero'>> = {
  setter: 'opposite', opposite: 'setter', outside1: 'outside2', outside2: 'outside1', middle1: 'middle2', middle2: 'middle1',
};

/** The role as it is played in the system: with two setters the place of the opposite is the one of the second setter. */
export const playedRole = (role: Role, system: AttackSystem = '5-1'): Role => (system !== '5-1' && role === 'opposite' ? 'setter' : role);

/**
 * Court position of who sets. 5-1: the setter. 4-2: the one of the two setters in the front row. 6-2: the one in the back row.
 * `setterPosition` is the position of the first setter; the second stands in diagonal.
 */
export function settingPosition(setterPosition: CourtPos, system: AttackSystem = '5-1'): CourtPos {
  if (system === '5-1') return setterPosition;
  return FRONT_ROW_POSITIONS.includes(setterPosition) === (system === '4-2') ? setterPosition : ((((setterPosition + 2) % 6) + 1) as CourtPos);
}

/** Where a front-row role goes at the net after the exchange (4 outside, 3 middle, 2 opposite or setter). */
export function netPositionOfRole(role: Role): NetPosition | null {
  return netPositionOfGroup(roleGroup(role));
}
