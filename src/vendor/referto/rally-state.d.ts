// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Types of rally-state.js (written here, not copied). Only what MatchUp reads.
import type { RefertoMatch, RefertoTeam } from './parser-api';

export interface RefertoSideState {
  /** Rotation of the team: the position (1-6) of its setter, null when it is not known or not reliable. */
  P: number | null;
  reliable: boolean;
  setter: { number: string | null; status: string };
  /** Jersey number of the server written on the scoresheet for this rally, null when not known. */
  server?: string | number | null;
  /** Players in positions 1-6 (index 0-5), null when not known. */
  positions?: Array<string | number | null>;
}

export interface RefertoRallyState {
  set: number;
  /** 1-based number of the rally in the set. */
  rally: number;
  winner: RefertoTeam;
  servingTeam: RefertoTeam;
  reliable: boolean;
  teams: Record<RefertoTeam, RefertoSideState>;
}

/** Rally by rally state of one set: who is on court and where, as Referto Volley computes it. */
export function setStates(match: RefertoMatch, setIndex: number): { set: number; complete: boolean; states: RefertoRallyState[] };
/** Possible setters of a roster, as normalized jersey numbers. */
export function setterNumbers(roster: RefertoMatch['roster']): string[];
/** Libero exchanges of one team in one set, in the order of the scoresheet: whom the libero replaced. */
export function liberoChains(set: RefertoMatch['sets'][number], team: RefertoTeam): Array<{ player: string; liberos: string[] }>;
/** Players entered in a double change (two or more substitutions at the same score) of one team in one set. */
export function doubleChangeEntrants(set: RefertoMatch['sets'][number], team: RefertoTeam): Set<string>;
