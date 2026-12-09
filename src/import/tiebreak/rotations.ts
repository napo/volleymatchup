// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Tiebreak Tech database (.db) to the "matchup-rotations" counts. The parser (./parser.ts) turns the SQLite file into the
// same intermediate match as a Data Volley file, so the rally counting is the one of ../datavolley/rotations.ts: nothing
// is counted twice and nothing is read as individual efficiency. A file can hold several games: the caller lists them and
// picks one. Whatever is not a Tiebreak database, or has no scouted rally, is reported with a code and never guessed.

import { DvwError, type DvwFile } from '../datavolley/rotations';
import { listTiebreakGames, parseTiebreakDatabase, type TiebreakGameInfo } from './parser';

export type { TiebreakGameInfo };
export const TIEBREAK_LABEL = 'Tiebreak Tech (.db)';

/** Games stored in the file. Throws DvwError('notTiebreak') when the bytes are not a Tiebreak database. */
export async function tiebreakGames(bytes: Uint8Array): Promise<TiebreakGameInfo[]> {
  try {
    const games = await listTiebreakGames(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
    if (games.length === 0) throw new DvwError('notTiebreak');
    return games;
  } catch (e) {
    throw e instanceof DvwError ? e : new DvwError('notTiebreak');
  }
}

/** One game of the file, ready for dvwRotations(): same shape as a Data Volley file. */
export async function readTiebreak(bytes: Uint8Array, gameId?: number): Promise<DvwFile> {
  try {
    const match = await parseTiebreakDatabase(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer,
      gameId === undefined ? {} : { gameId },
    );
    const home = match.teams.find((t) => t.side === 'home');
    const away = match.teams.find((t) => t.side === 'away');
    if (!home || !away || match.scoutRows.length === 0) throw new DvwError('notTiebreak');
    return { match, names: { home: home.name, away: away.name }, label: TIEBREAK_LABEL };
  } catch (e) {
    throw e instanceof DvwError ? e : new DvwError('notTiebreak');
  }
}
