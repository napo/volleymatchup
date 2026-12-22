// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The 12 phases of a matchup. Provenance: adapted from OpenVolleyScout
// (github.com/napo/openvolleyscout, commit 9afb5997), model/incastro.ts (phaseSequence),
// with the same semantics. Changes: standalone, plus the structure classes and the 72 starts.

import { attackStructureOfRotation, nextRotation, ROTATION_INDEXES, setterPositionOfRotation, type AttackSystem } from '../rotation/types';
import type { AttackStructure, CourtPos, RotationIndex } from '../rotation/types';

export const PHASES_PER_CYCLE = 12;

export interface PhaseStep {
  /** 0..11, 0 is the first rally of the set. */
  index: number;
  aServes: boolean;
  ra: RotationIndex;
  rb: RotationIndex;
}

/**
 * The 12 phases of a matchup, from the first of the set.
 *
 * A phase is a state (rotation of A, rotation of B, who serves). The server keeps serving in the
 * same phase as long as it wins; the phase ends when the RECEIVING team wins the rally: only that
 * team rotates, and it serves the next phase. So the phases alternate BP and CP for each team,
 * and after 12 of them both teams are back in the starting rotations.
 *
 * Rotation P1 is never simply paired with P1: the pairing follows the real succession of
 * service changes.
 */
export function phaseSequence(ra0: RotationIndex, rb0: RotationIndex, aServesFirst: boolean): PhaseStep[] {
  const steps: PhaseStep[] = [];
  let ra = ra0;
  let rb = rb0;
  let aServes = aServesFirst;
  for (let index = 0; index < PHASES_PER_CYCLE; index += 1) {
    steps.push({ index, aServes, ra, rb });
    if (aServes) rb = nextRotation(rb);
    else ra = nextRotation(ra);
    aServes = !aServes;
  }
  return steps;
}

/** BP: the team serves (break point chance). CP: the team receives (side-out, "cambio palla"). */
export type PhaseKind = 'BP' | 'CP';

export interface TeamPhaseView {
  rotation: RotationIndex;
  setterPosition: CourtPos;
  kind: PhaseKind;
  structure: AttackStructure;
  /** Label of the wheel slice: S (serving) or R (receiving) followed by the setter position, e.g. "S1", "R6". */
  code: string;
}

export interface Phase extends PhaseStep {
  A: TeamPhaseView;
  B: TeamPhaseView;
  /** The four structural configurations: own structure against the opponent one. */
  clash: StructureClash;
}

export type StructureClash = 'ATT2_ATT2' | 'ATT2_ATT3' | 'ATT3_ATT2' | 'ATT3_ATT3';

export const STRUCTURE_CLASHES: readonly StructureClash[] = ['ATT2_ATT2', 'ATT2_ATT3', 'ATT3_ATT2', 'ATT3_ATT3'];

function teamView(rotation: RotationIndex, serving: boolean, system: AttackSystem): TeamPhaseView {
  const setterPosition = setterPositionOfRotation(rotation);
  return {
    rotation,
    setterPosition,
    kind: serving ? 'BP' : 'CP',
    structure: attackStructureOfRotation(rotation, system),
    code: `${serving ? 'S' : 'R'}${setterPosition}`,
  };
}

/** The playing system of each team, for the ATT2/ATT3 counts: 5-1 when not given. */
export interface PhaseSystems { a?: AttackSystem; b?: AttackSystem }

export function describePhase(step: PhaseStep, systems: PhaseSystems = {}): Phase {
  const A = teamView(step.ra, step.aServes, systems.a ?? '5-1');
  const B = teamView(step.rb, !step.aServes, systems.b ?? '5-1');
  return { ...step, A, B, clash: `${A.structure}_${B.structure}` as StructureClash };
}

export const phasesOf = (ra0: RotationIndex, rb0: RotationIndex, aServesFirst: boolean, systems: PhaseSystems = {}): Phase[] =>
  phaseSequence(ra0, rb0, aServesFirst).map((step) => describePhase(step, systems));

export interface MatchupStart {
  ra0: RotationIndex;
  rb0: RotationIndex;
  aServesFirst: boolean;
}

/** The 72 theoretical starts: 6 own rotations x 6 opponent rotations x who serves first. */
export function allStarts(): MatchupStart[] {
  const starts: MatchupStart[] = [];
  for (const aServesFirst of [true, false]) {
    for (const ra0 of ROTATION_INDEXES) for (const rb0 of ROTATION_INDEXES) starts.push({ ra0, rb0, aServesFirst });
  }
  return starts;
}

/** Number of phases of the cycle in each structural configuration. */
export function countClashes(phases: readonly Phase[]): Record<StructureClash, number> {
  const counts: Record<StructureClash, number> = { ATT2_ATT2: 0, ATT2_ATT3: 0, ATT3_ATT2: 0, ATT3_ATT3: 0 };
  for (const phase of phases) counts[phase.clash] += 1;
  return counts;
}

/**
 * The Mazzanti-style table: one row for each rotation of the own team, with the phase where it
 * serves (BP) and the one where it receives (CP), each against the opponent rotation it meets.
 */
export interface TacticalRow {
  ownRotation: RotationIndex;
  bp: Phase;
  cp: Phase;
}

export function tacticalRows(phases: readonly Phase[]): TacticalRow[] {
  return ROTATION_INDEXES.map((ownRotation) => {
    const bp = phases.find((phase) => phase.ra === ownRotation && phase.aServes);
    const cp = phases.find((phase) => phase.ra === ownRotation && !phase.aServes);
    if (!bp || !cp) throw new Error(`Rotation ${ownRotation} is missing from the cycle`);
    return { ownRotation, bp, cp };
  });
}
