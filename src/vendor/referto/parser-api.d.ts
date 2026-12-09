// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Types of the scoresheet parser copied into this folder (see scripts/sync-referto.mjs). Written here, not copied:
// the copied files are plain JavaScript. Only what MatchUp uses is described; keep it in line with
// webapp/src/pdf-parser.js and rally-state.js of analisirefertogara.

export type RefertoTeam = 'own' | 'other';

export interface RefertoRosterEntry {
  number: number | string;
  name: string;
  /** Possible setter ("p" column of the scoresheet). */
  isSetter?: boolean;
  setterRole?: string;
}

export interface RefertoSet {
  number: number;
  /** Service-turn grids: the final score of each turn, 'X' on the first box of the receiving team. */
  own: Array<number | string>;
  other: Array<number | string>;
  lineup: string[];
  opponentLineup: string[];
  scoreOwn: number;
  scoreOther: number;
  [key: string]: unknown;
}

export interface RefertoMatch {
  id?: string;
  sourceFormat?: string;
  championship: string;
  team: string;
  opponent: string;
  /** ISO date, YYYY-MM-DD. */
  date: string;
  sets: RefertoSet[];
  roster: RefertoRosterEntry[];
  opponentRoster: RefertoRosterEntry[];
  importWarnings: Array<{ message?: string; [key: string]: unknown }>;
  setterChoices?: unknown[];
  [key: string]: unknown;
}
