// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// A file with two teams (Data Volley, Tiebreak Tech, Italian scoresheet) as the Statistics screen sees it: the user picks
// which team is read, the app counts its rallies per rotation and shows the players for the roster check. Whatever the
// format, only rallies are counted (docs/data-exchange.md).

import type { RoleSequence } from '../core/roles';
import type { MatchRoleFacts } from '../core/team/infer-roles';
import { isoDateOf } from '../core/stats/archive';
import type { SetterGuess } from './referto/infer-setters';
import type { MatchupRotationsData } from '../core/stats/exchange';
import type { ArchivePlayer } from '../exchange/zrv';
import type { TeamSide } from './datavolley/common';
import type { MatchSequence } from '../core/stats/sequence';
import { dvwPlayers, dvwRoleFacts, dvwRotations, dvwSequence, type DvwFile } from './datavolley/rotations';

export interface SideFile {
  names: Record<TeamSide, string>;
  /** Day of the match as YYYY-MM-DD, when the file says it. */
  date?: string | null;
  /** Counts the rallies of one team. `setter` (jersey number, or several separated by commas) is asked only by files that do not say who the setter is. */
  read: (side: TeamSide, setter?: string) => MatchupRotationsData;
  /** The championship written in the file, when there is one. */
  championship?: string | null;
  players: (side: TeamSide) => ArchivePlayer[];
  /** Lineups of the sets with the setter and the libero changes, to propose the roles (when the file has them). */
  roleFacts?: (side: TeamSide, setters?: readonly string[], sequence?: RoleSequence) => MatchRoleFacts;
  /** The order of the rallies of one team (set starts, service turns, serves in a row), when the file has the rallies one by one. */
  sequence?: (side: TeamSide, setter?: string) => MatchSequence | null;
  /** Candidates for the setter of a team, when the file does not say: the app asks the user. */
  setterChoices?: (side: TeamSide) => ArchivePlayer[];
  /** Setters the file lets deduce, to propose to the coach (a guess, always shown as such). `sequence` is the role order of the
   *  team when known (PSC or PCS); without it the guess assumes PSC and says so. */
  setterGuess?: (side: TeamSide, sequence?: RoleSequence) => SetterGuess | null;
}

export const fromDvw = (file: DvwFile): SideFile => ({
  names: file.names,
  date: isoDateOf(file.match.metadata?.date),
  championship: file.match.metadata?.league?.trim() || null,
  read: (side) => dvwRotations(file, side),
  sequence: (side) => dvwSequence(file, side),
  players: (side) => dvwPlayers(file, side),
  roleFacts: (side) => dvwRoleFacts(file, side),
});
