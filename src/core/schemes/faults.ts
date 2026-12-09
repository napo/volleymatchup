// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Positional faults (overlap) at the service hit, for the RECEIVING team, used to draw and check
// schemes. Ported from rotazionivolley (github.com/napo/rotazionivolley, web/src/state/positionalFaults.ts,
// same author, AGPL-3.0-or-later): the constraint pairs of FIVB rule 7.4 are the same, the code is rewritten
// to work on plain coordinates. Rulebook: FIVB Official Volleyball Rules 2025-2028.
//
// Coordinates are half-court percentages: x from zone 4 (0) to zone 2 (100), y from the net (0)
// to the end line (100). Rows of the rotation: front 4-3-2, back 5-6-1.

import type { CourtPos } from '../rotation/types';

export const RULEBOOK_VERSION = 'FIVB 2025-2028';

/** [front position, back position]: the front player must be closer to the net. */
export const FRONT_BACK_PAIRS: ReadonlyArray<readonly [CourtPos, CourtPos]> = [[4, 5], [3, 6], [2, 1]];
/** [left position, right position]: the left player must be further left (towards zone 4). */
export const LEFT_RIGHT_PAIRS: ReadonlyArray<readonly [CourtPos, CourtPos]> = [[4, 3], [3, 2], [5, 6], [6, 1]];

export interface Spot { x: number; y: number }
export type PositionedByRotation = Readonly<Partial<Record<CourtPos, Spot>>>;

export interface PositionalFault {
  kind: 'frontBack' | 'leftRight';
  /** The two rotation positions involved. */
  a: CourtPos;
  b: CourtPos;
}

/** Tolerance in percentage points: two players on the same line do not overlap. */
const EPS = 0.5;

/** Faults of a set of spots keyed by ROTATION position (where the player is in the rotation order). */
export function checkPositionalFaults(spots: PositionedByRotation): PositionalFault[] {
  const out: PositionalFault[] = [];
  for (const [front, back] of FRONT_BACK_PAIRS) {
    const f = spots[front]; const b = spots[back];
    if (f && b && f.y > b.y + EPS) out.push({ kind: 'frontBack', a: front, b: back });
  }
  for (const [left, right] of LEFT_RIGHT_PAIRS) {
    const l = spots[left]; const r = spots[right];
    if (l && r && l.x > r.x + EPS) out.push({ kind: 'leftRight', a: left, b: right });
  }
  return out;
}
