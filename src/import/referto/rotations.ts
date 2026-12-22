// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Italian scoresheet (referto di gara, PDF) to the "matchup-rotations" counts. The reading of the PDF is the parser of
// analisirefertogara (copied in src/vendor/referto, see scripts/sync-referto.mjs); the court state of every rally
// (who is where, who serves, the setter's position P) is computed by the same rally-state.js that Referto Volley uses.
// The scoresheet does not say who the setter is: the app proposes the setters it can deduce (infer-setters.ts), the user
// confirms or changes them, and a rally in which no setter is on court, or whose court state is not reliable, is left out and
// counted as excluded.
// Only rallies are counted; nothing is read as individual efficiency. Valid for the Italian (FIPAV) scoresheets.

import { isoDateOf } from '../../core/stats/archive';
import { matchSequenceOf, type MatchSequence, type SequenceRally, type SetterPosition } from '../../core/stats/sequence';
import { validateRotationsData, type MatchupRotationsData, type RallyCount } from '../../core/stats/exchange';
import type { ArchivePlayer } from '../../exchange/zrv';
import type { RefertoMatch, RefertoTeam } from '../../vendor/referto/parser-api';
import { setStates } from '../../vendor/referto/rally-state.js';
import type { TeamSide } from '../datavolley/common';
import { DvwError } from '../datavolley/rotations';
import type { SideFile } from '../side-file';
import { inferSetters, refertoRoleFacts } from './infer-setters';

export const REFERTO_LABEL = 'Referto di gara (PDF, Italia)';

const POS = [1, 2, 3, 4, 5, 6] as const;
const teamOf = (side: TeamSide): RefertoTeam => (side === 'home' ? 'own' : 'other');
const LIBERO = /\s-\s*L[12]?\s*$/i;
const rosterOf = (m: RefertoMatch, side: TeamSide) => (side === 'home' ? m.roster : m.opponentRoster);

const num = (v: unknown): string => { const x = String(v ?? '').trim(); return /^\d+$/.test(x) ? String(Number(x)) : ''; };

/** Jersey numbers of the players who took part in the match: in a starting lineup or in a substitution of some set. Empty when the
 *  sheet gives none (then the whole roster is offered). */
function participants(match: RefertoMatch, side: TeamSide): Set<string> {
  const out = new Set<string>();
  const own = side === 'home';
  for (const set of match.sets) {
    const lineup = (own ? set.lineup : set.opponentLineup) ?? [];
    for (const n of lineup) out.add(num(n));
    const subs = ((own ? set.substitutions : set.opponentSubstitutions) ?? []) as Array<{ in?: unknown; out?: unknown }>;
    for (const c of subs) { out.add(num(c?.in)); out.add(num(c?.out)); }
  }
  out.delete('');
  return out;
}

/** Players of one team for the roster check (everyone listed) or for the setter choice (only who took part, and no libero, who
 *  cannot be the setter). */
function players(match: RefertoMatch, side: TeamSide, forSetter: boolean): ArchivePlayer[] {
  const took = forSetter ? participants(match, side) : new Set<string>();
  return rosterOf(match, side)
    .filter((p) => (forSetter ? !LIBERO.test(p.name) && (took.size === 0 || took.has(num(p.number))) : true))
    .map((p) => ({ number: String(p.number), name: p.name.replace(LIBERO, '').trim() }))
    .sort((a, b) => Number(a.number) - Number(b.number));
}

/** The match with the given jersey numbers marked as the setters of the team (the "p" mark of the scoresheet). `setter` is one
 *  number or several separated by commas: a team can have more than one setter. */
function withSetter(match: RefertoMatch, side: TeamSide, setter: string | undefined): RefertoMatch {
  const numbers = new Set((setter ?? '').split(',').map((x) => x.trim()).filter(Boolean));
  const mark = (roster: RefertoMatch['roster']) => roster.map((p) => ({ ...p, isSetter: numbers.has(String(p.number)) }));
  return side === 'home' ? { ...match, roster: mark(match.roster) } : { ...match, opponentRoster: mark(match.opponentRoster) };
}

/** Counts the rallies of one team of the scoresheet. Throws DvwError('noSetter') until a setter is given. */
export function refertoRotations(match: RefertoMatch, side: TeamSide, setter: string | undefined, appVersion = ''): MatchupRotationsData {
  if (!setter) throw new DvwError('noSetter');
  const marked = withSetter(match, side, setter);
  const team = teamOf(side);
  const bp = new Map<number, RallyCount>();
  const cp = new Map<number, RallyCount>();
  const bump = (m: Map<number, RallyCount>, p: number, won: boolean): void => {
    const c = m.get(p) ?? { rallies: 0, won: 0 };
    c.rallies += 1;
    if (won) c.won += 1;
    m.set(p, c);
  };
  let used = 0;
  let excluded = 0;
  let sets = 0;
  marked.sets.forEach((_, index) => {
    let inSet = 0;
    for (const state of setStates(marked, index).states) {
      const P = state.teams[team].P;
      if (P === null || !Number.isInteger(P) || P < 1 || P > 6) { excluded += 1; continue; }
      bump(state.servingTeam === team ? bp : cp, P, state.winner === team);
      used += 1;
      inSet += 1;
    }
    if (inSet > 0) sets += 1;
  });
  if (used === 0) throw new DvwError('noRallies');
  const empty = (): RallyCount => ({ rallies: 0, won: 0 });
  const data: MatchupRotationsData = {
    format: 'matchup-rotations', version: 1,
    source: { app: REFERTO_LABEL, version: appVersion || 'file', exportedAt: new Date().toISOString() },
    team: { name: side === 'home' ? match.team : match.opponent, system: '5-1' },
    sample: { matches: 1, sets, rallies: used, excludedRallies: excluded },
    rotations: POS.map((p) => ({ setterPosition: p, bp: { ...(bp.get(p) ?? empty()) }, cp: { ...(cp.get(p) ?? empty()) } })),
  };
  const checked = validateRotationsData(data);
  if (!checked.ok) throw new DvwError('damaged');
  return checked.data;
}

/** The order of the rallies of one team of the scoresheet: set starts, service turns, serves in a row per server. */
export function refertoSequence(match: RefertoMatch, side: TeamSide, setter: string | undefined): MatchSequence | null {
  if (!setter) return null;
  const marked = withSetter(match, side, setter);
  const team = teamOf(side);
  const rallies: SequenceRally[] = [];
  marked.sets.forEach((_, index) => {
    for (const state of setStates(marked, index).states) {
      const mine = state.teams[team];
      const serving = state.servingTeam === team;
      const server = serving ? (mine.server ?? mine.positions?.[0] ?? null) : null;
      rallies.push({ set: state.set, P: mine.P, serving, server: server === null || server === undefined || server === '' ? null : String(server) });
    }
  });
  const sequence = matchSequenceOf(rallies);
  if (!sequence) return null;
  // The start of a set is written on the sheet: the setter's column in the lineup (column I is P1, column II is P2...). It wins
  // over the court state of the first rally, which can be uncertain. Only one of the setters must be in the lineup.
  const setters = new Set(setter.split(',').map(num).filter(Boolean));
  const own = side === 'home';
  for (const start of sequence.starts) {
    const set = match.sets.find((s, i) => (Number(s.number) || i + 1) === start.set);
    const lineup = ((own ? set?.lineup : set?.opponentLineup) ?? []).map(num);
    const cols = lineup.map((n, c) => (setters.has(n) ? c : -1)).filter((c) => c >= 0);
    if (lineup.length === 6 && cols.length === 1) start.setterPosition = (cols[0]! + 1) as SetterPosition;
  }
  return sequence;
}

/** The scoresheet as a two-team file for the Statistics screen. */
export function refertoFile(match: RefertoMatch): SideFile {
  return {
    names: { home: match.team, away: match.opponent },
    date: isoDateOf(match.date),
    championship: match.championship?.trim() || null,
    read: (side, setter) => refertoRotations(match, side, setter),
    sequence: (side, setter) => refertoSequence(match, side, setter),
    players: (side) => players(match, side, false),
    setterChoices: (side) => players(match, side, true),
    setterGuess: (side, sequence) => inferSetters(match, side, sequence),
    roleFacts: (side, setters, sequence) => refertoRoleFacts(match, side, setters ?? inferSetters(match, side, sequence)?.setters ?? []),
  };
}

/** Reads a scoresheet PDF (the module of the parser, with pdf.js, is loaded only now). Any failure is DvwError('refertoFailed'). */
export async function readRefertoPdf(file: File, onProgress?: (message: string) => void): Promise<RefertoMatch> {
  try {
    const { importPdf } = await import('../../vendor/referto/pdf.js');
    const match = await importPdf(file, onProgress ? { onProgress } : {});
    if (!match.sets?.length) throw new DvwError('refertoFailed');
    return match;
  } catch {
    throw new DvwError('refertoFailed');
  }
}
