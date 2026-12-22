// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// A proposal of the roles of a roster from the files of its matches: the starting lineup of each set
// (columns I..VI), who the setter was, and who the libero went in for. The libero usually replaces the
// middles; once the setter is known, the playing system and the role sequence give the other roles.
// Only a proposal: the coach checks it (the files never write the roles).

import type { Role, RoleSequence } from '../roles';
import type { PlayingSystem } from './team';

/** One set of one match: the six numbers of the lineup in columns I..VI and the number of the setter, when known. */
export interface LineupFact { six: readonly string[]; setter: string | null }
/** What one match says about a team: the lineups of its sets and the numbers the libero went in for (one entry per change). */
export interface MatchRoleFacts {
  lineups: readonly LineupFact[];
  liberoFor: readonly string[];
  /** Roles written in the file by whoever scouted the match (Data Volley, Tiebreak), by jersey: a strong hint, not a fact. */
  declared?: Readonly<Record<string, Exclude<Role, 'libero'>>>;
}

/** The roles after the setter, in the order of the lineup (columns after his), for each system and sequence. */
const AFTER_SETTER: Record<PlayingSystem, Record<RoleSequence, readonly Role[]>> = {
  '5-1': {
    PSC: ['outside1', 'middle2', 'opposite', 'outside2', 'middle1'],
    PCS: ['middle1', 'outside2', 'opposite', 'middle2', 'outside1'],
  },
  // two setters in diagonal: the one opposite the setter is the second setter
  '4-2': {
    PSC: ['outside1', 'middle2', 'setter', 'outside2', 'middle1'],
    PCS: ['middle1', 'outside2', 'setter', 'middle2', 'outside1'],
  },
  '6-2': {
    PSC: ['outside1', 'middle2', 'setter', 'outside2', 'middle1'],
    PCS: ['middle1', 'outside2', 'setter', 'middle2', 'outside1'],
  },
};

const isMiddle = (r: Role): boolean => r === 'middle1' || r === 'middle2';

/**
 * The role most supported for each number, from the lineups (once the setter is known) and the libero changes (which point
 * to the middles). A number with no evidence is left out. The libero numbers themselves are not given here.
 */
export function inferRoles(matches: readonly MatchRoleFacts[], sequence: RoleSequence = 'PSC', system: PlayingSystem = '5-1'): Map<string, Role> {
  const votes = new Map<string, Map<Role, number>>();
  const vote = (n: string, r: Role, w: number) => {
    const m = votes.get(n) ?? new Map<Role, number>();
    m.set(r, (m.get(r) ?? 0) + w);
    votes.set(n, m);
  };
  const liberoCount = new Map<string, number>();
  for (const match of matches) {
    for (const [n, r] of Object.entries(match.declared ?? {})) vote(n, r, 3);
    for (const n of match.liberoFor) liberoCount.set(n, (liberoCount.get(n) ?? 0) + 1);
    for (const set of match.lineups) {
      const c = set.setter ? set.six.indexOf(set.setter) : -1;
      if (c < 0 || set.six.length !== 6) continue;
      vote(set.six[c]!, 'setter', 2);
      AFTER_SETTER[system][sequence].forEach((role, k) => vote(set.six[(c + 1 + k) % 6]!, role, 1));
    }
  }
  // the libero goes in for the middles: a strong hint, which also settles a middle the lineup alone could not
  for (const [n, count] of liberoCount) {
    const m = votes.get(n);
    const middle = m ? ([...m].filter(([r]) => isMiddle(r)).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'middle1') : 'middle1';
    vote(n, middle, 2 * count);
  }
  const out = new Map<string, Role>();
  for (const [n, m] of votes) {
    const best = [...m].sort((a, b) => b[1] - a[1])[0];
    if (best) out.set(n, best[0]);
  }
  return out;
}

/** A starting six read from the files: the jersey of each role and the court position of the setter at the start. */
export interface FileLineup { byRole: Partial<Record<Role, string>>; setterPosition: 1 | 2 | 3 | 4 | 5 | 6 }

/**
 * The starting six of the latest match (its first set whose setter is known), with the roles of the system and sequence given:
 * the real order around the court, which a lineup made from the roster alone cannot know. Null with no such set.
 * Column I of the scoresheet is court position 1, so the setter in column c (0-based) starts in position c + 1.
 */
export function lineupFromFacts(matches: readonly MatchRoleFacts[], sequence: RoleSequence = 'PSC', system: PlayingSystem = '5-1'): FileLineup | null {
  for (let m = matches.length - 1; m >= 0; m--) {
    for (const set of matches[m]!.lineups) {
      const c = set.setter ? set.six.indexOf(set.setter) : -1;
      if (c < 0 || set.six.length !== 6) continue;
      const byRole: Partial<Record<Role, string>> = { setter: set.six[c]! };
      AFTER_SETTER[system][sequence].forEach((role, k) => {
        // in a 4-2 the second setter takes the place of the opposite in the six
        byRole[role === 'setter' ? 'opposite' : role] = set.six[(c + 1 + k) % 6]!;
      });
      return { byRole, setterPosition: (c + 1) as FileLineup['setterPosition'] };
    }
  }
  return null;
}
