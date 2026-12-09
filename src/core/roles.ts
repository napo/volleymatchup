// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Roles of the 5-1 system and where each role stands for a given setter position.
// Role ids are language-neutral: labels come from the i18n messages.
// Provenance: the role order is the OpenVolleyScout default (ROLE_ORDER_SEQUENCES.PSC, commit
// 9afb5997, same author); the offset arithmetic is rewritten here.

import type { CourtPos, NetPosition, RoleGroup } from './rotation/types';

export type Role = 'setter' | 'opposite' | 'outside1' | 'outside2' | 'middle1' | 'middle2' | 'libero';

/** The six roles that rotate (the libero is not part of the six). */
export const ROTATING_ROLES: readonly Exclude<Role, 'libero'>[] = ['setter', 'outside1', 'middle2', 'opposite', 'outside2', 'middle1'];
export const ALL_ROLES: readonly Role[] = [...ROTATING_ROLES, 'libero'];

/** Role at court position 1..6 when the setter is in position 1 (setter, S1, C2, O, S2, C1). */
const BASE_SEQUENCE = ROTATING_ROLES;

export const roleGroup = (role: Role): RoleGroup =>
  role === 'setter' ? 'setter' : role === 'opposite' ? 'opposite' : role === 'libero' ? 'libero' : role.startsWith('outside') ? 'outside' : 'middle';

/** Court position (rotation position, 1..6) of a rotating role, for a setter in `setterPosition`. */
export function courtPositionOfRole(role: Exclude<Role, 'libero'>, setterPosition: CourtPos): CourtPos {
  const index = BASE_SEQUENCE.indexOf(role);
  const turns = (1 - setterPosition + 6) % 6; // rotations done since the setter was in 1
  return ((((index - turns) % 6) + 6) % 6 + 1) as CourtPos;
}

/** Role that stands in a court position (rotation position), for a setter in `setterPosition`. */
export function roleAtPosition(position: CourtPos, setterPosition: CourtPos): Exclude<Role, 'libero'> {
  const turns = (1 - setterPosition + 6) % 6;
  return BASE_SEQUENCE[(position - 1 + turns) % 6] as Exclude<Role, 'libero'>;
}

/** Roles in the front row for a setter in `setterPosition`, in rotation positions 4, 3, 2 (the libero never plays there). */
export function frontRowRoles(setterPosition: CourtPos): Exclude<Role, 'libero'>[] {
  return ([4, 3, 2] as const).map((position) => roleAtPosition(position, setterPosition));
}

/** Where a front-row role goes at the net after the exchange (4 outside, 3 middle, 2 opposite or setter). */
export function netPositionOfRole(role: Role): NetPosition | null {
  const g = roleGroup(role);
  return g === 'outside' ? 4 : g === 'middle' ? 3 : g === 'opposite' || g === 'setter' ? 2 : null;
}
