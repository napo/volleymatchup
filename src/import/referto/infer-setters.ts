// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Setters deduced from an Italian scoresheet, to propose to the coach (never used without the coach's confirmation).
// The scoresheet does not say who sets, but it says enough in the usual 5-1:
// - the libero replaces the middle blockers, and the scoresheet lists whom it replaced;
// - in the PSC order (P S1 C2 O S2 C1, columns I-VI) the setter and the opposite are the columns right after the two middles,
//   in the PCS order (P C1 S2 O C2 S1) the columns right before them: one of them is the setter, the other the opposite. The
//   order of the team is given by the caller; when it is not known, PSC (the most used) is assumed and the guess says so;
// - which of the two: the one who starts in column I (P1) more often, the most common start;
// - the second setter enters in the setter's column, or in the opposite's column in a double change (setter and opposite out).
// A "p" mark of the roster, when the sheet has one, wins over everything. The result is a guess and is labelled so.

import type { RefertoMatch, RefertoSet } from '../../vendor/referto/parser-api';
import { doubleChangeEntrants, liberoChains } from '../../vendor/referto/rally-state.js';
import type { LineupFact, MatchRoleFacts } from '../../core/team/infer-roles';
import type { TeamSide } from '../datavolley/common';
import type { RoleSequence } from '../../core/roles';

export interface SetterGuess {
  /** The proposal: the starting setter first, then the second setters. Empty when the sheet does not tell which of the pair sets. */
  setters: string[];
  /** The setter-opposite diagonal found from the libero, when one was found. */
  pair: [string, string] | null;
  /** How the proposal was found: the "p" mark of the roster, or deduced from libero, lineups and substitutions. */
  how: 'marked' | 'deduced';
  /** Set when the role order of the team was not known and PSC was assumed to find the diagonal. */
  assumed?: true;
}

const num = (v: unknown): string => { const x = String(v ?? '').trim(); return /^\d+$/.test(x) ? String(Number(x)) : ''; };
const lineupOf = (set: RefertoSet, own: boolean): string[] => ((own ? set.lineup : set.opponentLineup) ?? []).map(num);
const subsOf = (set: RefertoSet, own: boolean): string[] =>
  (((own ? set.substitutions : set.opponentSubstitutions) ?? []) as Array<{ in?: unknown }>).map((c) => num(c?.in));

/** Columns (0-5) of the setter-opposite diagonal of a lineup, from the players the libero replaced; null when none of them is in it. */
function diagonal(lineup: readonly string[], replaced: ReadonlyMap<string, number>, sequence: RoleSequence): [number, number] | null {
  let best = -1;
  let score = 0;
  for (let c = 0; c < 3; c++) {
    const s = (replaced.get(lineup[c] ?? '') ?? 0) + (replaced.get(lineup[c + 3] ?? '') ?? 0);
    if (s > score) { score = s; best = c; }
  }
  if (best < 0) return null;
  return sequence === 'PSC' ? [(best + 1) % 6, (best + 4) % 6] : [(best + 5) % 6, (best + 2) % 6];
}

/** The setters of one team of the scoresheet as far as the sheet tells, or null when it tells nothing. */
export function inferSetters(match: RefertoMatch, side: TeamSide, sequence?: RoleSequence): SetterGuess | null {
  const own = side === 'home';
  const roster = own ? match.roster : match.opponentRoster;
  const marked = (roster ?? []).filter((p) => p.isSetter || p.setterRole === 'P1' || p.setterRole === 'P2').map((p) => num(p.number)).filter(Boolean);
  if (marked.length > 0) return { setters: [...new Set(marked)], pair: null, how: 'marked' };

  const team = own ? 'own' : 'other';
  const order: RoleSequence = sequence ?? 'PSC';
  const assumed = sequence === undefined ? { assumed: true as const } : {};
  const sets = match.sets.map((set) => {
    const lineup = lineupOf(set, own);
    const replaced = new Map<string, number>();
    for (const chain of liberoChains(set, team)) replaced.set(num(chain.player), (replaced.get(num(chain.player)) ?? 0) + 1);
    return { set, lineup, cols: lineup.length === 6 ? diagonal(lineup, replaced, order) : null };
  });
  // In the diagonal in how many sets, and in column I (P1 at the start) in how many.
  const inPair = new Map<string, number>();
  const inP1 = new Map<string, number>();
  const partners = new Map<string, Map<string, number>>();
  const add = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const { lineup, cols } of sets) {
    if (!cols) continue;
    const [a, b] = [lineup[cols[0]]!, lineup[cols[1]]!];
    if (!a || !b) continue;
    add(inPair, a); add(inPair, b);
    if (cols[0] === 0) add(inP1, a);
    if (cols[1] === 0) add(inP1, b);
    for (const [x, y] of [[a, b], [b, a]] as const) { const p = partners.get(x) ?? new Map<string, number>(); add(p, y); partners.set(x, p); }
  }
  if (inPair.size === 0) return null;
  const rank = [...inPair.keys()].sort((x, y) => (inPair.get(y)! - inPair.get(x)!) || ((inP1.get(y) ?? 0) - (inP1.get(x) ?? 0)) || Number(x) - Number(y));
  const first = rank[0]!;
  const partner = [...(partners.get(first) ?? new Map<string, number>()).entries()].sort((x, y) => y[1] - x[1])[0]?.[0];
  if (!partner) return null;
  const pair: [string, string] = [first, partner];
  // Which of the two sets: the one who starts in P1 more often. A tie leaves the choice to the coach.
  const p1 = (n: string) => inP1.get(n) ?? 0;
  if (p1(first) === p1(partner)) return { setters: [], pair, how: 'deduced', ...assumed };
  const setter = p1(first) > p1(partner) ? first : partner;
  const opposite = setter === first ? partner : first;

  const seconds = new Set<string>();
  for (const { set, lineup, cols } of sets) {
    const subs = subsOf(set, own);
    const double = doubleChangeEntrants(set, team);
    const s = lineup.indexOf(setter);
    const o = lineup.indexOf(opposite);
    if (s >= 0 && subs[s] && !double.has(subs[s]!)) seconds.add(subs[s]!);
    if (o >= 0 && subs[o] && double.has(subs[o]!)) seconds.add(subs[o]!);
    // A set started without the setter: the other player of the diagonal of the opposite sets.
    if (s < 0 && o >= 0 && cols && cols.includes(o)) { const other = lineup[cols[0] === o ? cols[1] : cols[0]]; if (other) seconds.add(other); }
  }
  seconds.delete(setter);
  seconds.delete(opposite);
  return { setters: [setter, ...[...seconds].sort((x, y) => Number(x) - Number(y))], pair, how: 'deduced', ...assumed };
}

/**
 * What the scoresheet says about the roles of one team: the lineup of each set (columns I..VI) with its setter (the first of the
 * setters given that is in the lineup) and whom the libero replaced. Read by core/team/infer-roles to propose the roles.
 */
export function refertoRoleFacts(match: RefertoMatch, side: TeamSide, setters: readonly string[]): MatchRoleFacts {
  const own = side === 'home';
  const team = own ? 'own' : 'other';
  const wanted = setters.map(num).filter(Boolean);
  const lineups: LineupFact[] = [];
  const liberoFor: string[] = [];
  for (const set of match.sets) {
    const six = lineupOf(set, own);
    if (six.length === 6 && six.every(Boolean)) lineups.push({ six, setter: wanted.find((s) => six.includes(s)) ?? null });
    for (const chain of liberoChains(set, team)) { const n = num(chain.player); if (n) liberoFor.push(n); }
  }
  return { lineups, liberoFor };
}
