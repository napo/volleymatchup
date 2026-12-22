// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Rotation model: indexes, court positions and net positions. No React, no DOM.
//
// Provenance: adapted from OpenVolleyScout (github.com/napo/openvolleyscout, commit 9afb5997),
// src/features/analytics/matchup/model/types.ts and incastro.ts. Changes: only the rotation
// part is kept, ATT2/ATT3 helpers are new.

/** The six rotations of a team in the order they advance after a won side-out: 0 = P1, 1 = P6, 2 = P5, 3 = P4, 4 = P3, 5 = P2. */
export type RotationIndex = 0 | 1 | 2 | 3 | 4 | 5;

export const ROTATION_INDEXES: readonly RotationIndex[] = [0, 1, 2, 3, 4, 5];

/** Court position 1..6 (volleyball numbering). */
export type CourtPos = 1 | 2 | 3 | 4 | 5 | 6;

/** Setter position (P1..P6) of each rotation index. */
export const ROTATION_SETTER_POSITIONS: readonly CourtPos[] = [1, 6, 5, 4, 3, 2];

export const FRONT_ROW_POSITIONS: readonly CourtPos[] = [4, 3, 2];
export const BACK_ROW_POSITIONS: readonly CourtPos[] = [1, 6, 5];

/** Rotation after a side-out won by the team (setter P1 -> P6 -> P5 ... -> P2 -> P1). */
export const nextRotation = (rotation: RotationIndex): RotationIndex => ((rotation + 1) % 6) as RotationIndex;

/** Same step, any integer, wrapped into 0..5. */
export const shiftRotation = (rotation: RotationIndex, steps: number): RotationIndex =>
  ((((rotation + steps) % 6) + 6) % 6) as RotationIndex;

export function rotationIndexFromSetterPosition(position: number): RotationIndex | null {
  const index = ROTATION_SETTER_POSITIONS.indexOf(position as CourtPos);
  return index < 0 ? null : (index as RotationIndex);
}

export const setterPositionOfRotation = (rotation: RotationIndex): CourtPos => ROTATION_SETTER_POSITIONS[rotation] as CourtPos;

/** The two teams: A is the own team (inner hexagon), B the opponent (outer hexagon). */
export type TeamId = 'A' | 'B';
export const otherTeam = (team: TeamId): TeamId => (team === 'A' ? 'B' : 'A');

/** Role groups. 'setter' also stands for a second setter in a future 6-2 system. */
export type RoleGroup = 'setter' | 'outside' | 'opposite' | 'middle' | 'libero';

/** A place at the net after the exchange: 4 (left), 3 (centre), 2 (right). */
export type NetPosition = 4 | 3 | 2;
export const NET_POSITIONS: readonly NetPosition[] = [4, 3, 2];

/** The place of the opponent standing in front: 4 faces 2, 3 faces 3, 2 faces 4. */
export const facingNetPosition = (position: NetPosition): NetPosition => (6 - position) as NetPosition;

/**
 * Where a front-row player goes after the exchange, by ROLE: outside hitter in 4, middle in 3,
 * opposite or setter in 2. Null for a libero or an unknown role (never guessed).
 */
export function netPositionOfGroup(role: RoleGroup | null): NetPosition | null {
  if (role === 'outside') return 4;
  if (role === 'middle') return 3;
  if (role === 'opposite' || role === 'setter') return 2;
  return null;
}

/**
 * Number of front-row attackers, from the setter position and the playing system.
 * 5-1: ATT3 with the setter in the back row (1, 6, 5), ATT2 with the setter in the front row (2, 3, 4).
 * 4-2: two setters in diagonal, the one in the front row sets: always two front-row attackers (ATT2).
 * 6-2: two setters in diagonal, the one in the back row sets (penetrates) and the other attacks: always three (ATT3).
 * It does not count back-row attacks (pipe, opposite from the second line). Neither value is good or bad in itself.
 */
export type AttackStructure = 'ATT2' | 'ATT3';
/** The playing systems the counts know (the same values as the team's system). */
export type AttackSystem = '5-1' | '4-2' | '6-2';

export function attackStructureOf(setterPosition: CourtPos, system: AttackSystem = '5-1'): AttackStructure {
  if (system === '4-2') return 'ATT2';
  if (system === '6-2') return 'ATT3';
  return FRONT_ROW_POSITIONS.includes(setterPosition) ? 'ATT2' : 'ATT3';
}

export const attackStructureOfRotation = (rotation: RotationIndex, system: AttackSystem = '5-1'): AttackStructure =>
  attackStructureOf(setterPositionOfRotation(rotation), system);
