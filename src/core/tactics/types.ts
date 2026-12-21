// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The coach's tactical intentions ("Quale tattica vuoi adottare?"). An intention is a plain
// data record: what the coach wants or wants to avoid, how much it matters, whether it is a must,
// and over which phases it counts. Free notes are separate and are NEVER turned into intentions
// by the engine.

import type { AttackStructure, CourtPos } from '../rotation/types';

export type Preference = 'want' | 'avoid';
/** 1 is the most important. The priority only sets the default weight of the intention in the tactical index. */
export type Priority = 1 | 2 | 3;

/** The whole cycle of 12 phases, or only the first N phases of the set. */
export type Scope = { kind: 'all' } | { kind: 'first'; phases: number };

interface Base {
  id: string;
  preference: Preference;
  priority: Priority;
  /** A must: a start that does not meet it is kept in the table, marked as not meeting a must. Never dropped silently. */
  mandatory: boolean;
  scope: Scope;
  /** For a 'want': at least once in the scope ('some', default) or in EVERY phase of the scope ('always'). Not for 'serve' and 'start'. */
  coverage?: 'some' | 'always';
  /** For a 'want' with coverage 'some': at least this many phases of the scope (2 or more; absent means once). */
  atLeast?: number;
  /** Free text of the coach about this intention. Not interpreted. */
  note: string;
}

/**
 * My athlete faces one or more of their athletes at the net, after the exchange of roles (a block/attack matchup).
 * With several opponents the request holds in a phase when my athlete faces ANY of them; the count of each one
 * stays available (see `matchupBreakdown`).
 */
/** A number of times, 'max' (as many as possible) or null (not asked). */
export type MatchupCount = number | 'max' | null;

export interface MatchupIntent extends Base {
  kind: 'matchup'; myPlayerId: string; theirPlayerIds: string[];
  /**
   * How many times the matchup happens, separately in the phases where we serve (BP) and where we receive (CP); null: not asked;
   * 'max': as many times as possible (the most this matchup can happen in a start, in that kind of phase).
   * With a count the request is "exactly this many times" (a want) or "not this combination" (an avoid); `coverage` does not apply.
   * Without it the request is the old one: at least once (or in every phase), or never.
   */
  counts?: { serve: MatchupCount; receive: MatchupCount };
}

/** Structure of the front row (ATT2 / ATT3) of mine and/or theirs. No value is attached to a structure: the coach says what he wants. */
export interface StructureIntent extends Base { kind: 'structure'; mine: AttackStructure | null; theirs: AttackStructure | null }

/**
 * A player serves. side 'own': my player serves; otherRotations are the setter positions of THEIR team he serves against (empty: any).
 * side 'opp': their player serves; otherRotations are MY setter positions he serves against (empty: any).
 */
export interface ServeIntent extends Base { kind: 'serve'; side: 'own' | 'opp'; playerId: string; otherRotations: CourtPos[] }

/** How the set starts: my setter in one of these positions, and/or who serves first. */
export interface StartIntent extends Base { kind: 'start'; myPositions: CourtPos[]; firstServe: 'own' | 'opp' | null }

export type Intent = MatchupIntent | StructureIntent | ServeIntent | StartIntent;
export type IntentKind = Intent['kind'];
export const INTENT_KINDS: readonly IntentKind[] = ['matchup', 'structure', 'serve', 'start'];

export interface Weights { 1: number; 2: number; 3: number }
export const DEFAULT_WEIGHTS: Weights = { 1: 3, 2: 2, 3: 1 };

/** What the coach has written, kept in the local archive. */
export interface TacticsState {
  intents: Intent[];
  weights: Weights;
  /** How the 12 phases count inside a request: all equal (no data needed) or by the expected visits estimated from the data. */
  phaseWeighting: 'equal' | 'visits';
  /** Free notes: never turned into constraints. */
  notes: string;
}

export const emptyTactics = (): TacticsState => ({ intents: [], weights: { ...DEFAULT_WEIGHTS }, phaseWeighting: 'equal', notes: '' });
