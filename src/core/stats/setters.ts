// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Who the setters of a team are, remembered between matches (pure TypeScript: no storage). A scoresheet does not say who sets, so the
// coach says it once; the next sheet of the same team asks only about the jersey numbers never seen before.

/** What is known of a team: the jersey numbers seen in the matches read so far, and which of them are setters. */
export interface KnownSetters { players: string[]; setters: string[] }

export interface SetterQuestion {
  /** Setters already known for the team (never asked again). */
  setters: string[];
  /** Jersey numbers the coach has to say about: all of them for a team never seen, only the new ones for a known team. */
  ask: string[];
}

const unique = (xs: readonly string[]): string[] => [...new Set(xs)];

/** What to ask for a team whose players in this match are `numbers`. Nothing to ask when every number is known and a setter is known. */
export function setterQuestion(known: KnownSetters | undefined, numbers: readonly string[]): SetterQuestion {
  if (!known || known.setters.length === 0) return { setters: [], ask: unique(numbers) };
  const seen = new Set(known.players);
  return { setters: [...known.setters], ask: unique(numbers).filter((n) => !seen.has(n)) };
}

/** The knowledge after a match: the numbers seen and the setters chosen are added, nothing is forgotten. */
export function rememberSetters(known: KnownSetters | undefined, numbers: readonly string[], setters: readonly string[]): KnownSetters {
  return { players: unique([...(known?.players ?? []), ...numbers]), setters: unique([...(known?.setters ?? []), ...setters]) };
}
