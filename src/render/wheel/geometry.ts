// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Geometry and logic of the wheel, shared by the interactive wheel, the SVG export and the
// printable board: one definition of the 12 slices, their order and how the inner hexagon sits
// on the outer one.
//
// Slots are the 12 angular positions of a hexagon, numbered clockwise from the top: slot t spans
// [30 t, 30 (t + 1)] degrees. A hexagon has 12 slices; slice 2m is "S" (serving) and slice 2m + 1
// is "R" (receiving) of rotation m (setter position 1, 6, 5, 4, 3, 2 going clockwise, as the
// paper board of the author).
//
// The inner hexagon (own team) is turned by `offset` slots: its slice s is shown at slot s + offset.
// Where the two hexagons are aligned (offset odd) every slot pairs an S with an R: the 12 pairs are
// the 12 phases of the cycle, all visible at once.

import { attackStructureOfRotation, setterPositionOfRotation, shiftRotation } from '../../core/rotation/types';
import type { AttackStructure, CourtPos, RotationIndex } from '../../core/rotation/types';
import { phaseSequence } from '../../core/clash/phases';
import type { MatchupStart } from '../../core/clash/phases';

export const SLOTS = 12;
export type SliceKind = 'S' | 'R';

export interface SliceSpec {
  /** Index of the slice in its own hexagon, 0..11. */
  slice: number;
  kind: SliceKind;
  rotation: RotationIndex;
  setterPosition: CourtPos;
  structure: AttackStructure;
  /** "S1", "R6", ... */
  code: string;
}

/** The 12 slices of a hexagon: one definition for both hexagons. */
export const WHEEL_SLICES: readonly SliceSpec[] = Array.from({ length: SLOTS }, (_, slice) => {
  const rotation = Math.floor(slice / 2) as RotationIndex;
  const kind: SliceKind = slice % 2 === 0 ? 'S' : 'R';
  const setterPosition = setterPositionOfRotation(rotation);
  return { slice, kind, rotation, setterPosition, structure: attackStructureOfRotation(rotation), code: `${kind}${setterPosition}` };
});

export const mod12 = (value: number): number => ((value % SLOTS) + SLOTS) % SLOTS;

/** Slice index of a team in a rotation, serving (S) or receiving (R). */
export const sliceOf = (rotation: RotationIndex, serving: boolean): number => rotation * 2 + (serving ? 0 : 1);

export interface Alignment {
  /** Slots the inner hexagon is turned by (always odd for a valid start). */
  offset: number;
  /** Slot of the first phase of the set. */
  startSlot: number;
  /** Slot of each of the 12 phases, in play order. */
  phaseSlots: number[];
}

/**
 * Where the inner hexagon sits for a start. Phase k puts the inner slice of A (S when A serves,
 * R when it receives) over the outer slice of B (the opposite kind): the offset is the same for
 * the 12 phases, which is what makes one position of the board show the whole cycle.
 */
export function alignmentOf(start: MatchupStart): Alignment {
  const steps = phaseSequence(start.ra0, start.rb0, start.aServesFirst);
  const slots = steps.map((step) => sliceOf(step.rb, !step.aServes));
  const first = steps[0]!;
  const offset = mod12(slots[0]! - sliceOf(first.ra, first.aServes));
  return { offset, startSlot: slots[0]!, phaseSlots: slots };
}

/** The start of A that gives the same board position when A turns the inner hexagon by `quarterTurns` x 60 degrees clockwise. */
export function turnInner(start: MatchupStart, turns: number): MatchupStart {
  return { ...start, ra0: shiftRotation(start.ra0, -turns) };
}

/** The slice of the inner (A) and outer (B) hexagon at a slot, for an offset. */
export function pairAtSlot(slot: number, offset: number): { outer: SliceSpec; inner: SliceSpec } {
  return { outer: WHEEL_SLICES[mod12(slot)]!, inner: WHEEL_SLICES[mod12(slot - offset)]! };
}

/** Distance from the centre of the boundary of a flat-top hexagon of circumradius R, at `degrees` clockwise from the top (0 = edge midpoint, 30 = vertex). */
export function hexRadiusAt(degrees: number, circumradius: number): number {
  const apothem = (circumradius * Math.sqrt(3)) / 2;
  const rem = ((degrees % 60) + 60) % 60;
  const delta = rem <= 30 ? rem : rem - 60;
  return apothem / Math.cos((delta * Math.PI) / 180);
}
