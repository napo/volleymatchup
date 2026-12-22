// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Data Volley file (.dvw, also written by OpenVolleyScout) to the "matchup-rotations" counts. The parser (./parser.ts)
// gives, for every touch, the setter position of both teams. A rally starts with a serve and ends with the "point" row
// that follows; for the chosen team it counts as a break point (BP) rally when that team served, as a side-out (CP)
// rally when it received, and as won when the point is its own. Only rallies are counted (docs/data-exchange.md):
// nothing is read as individual efficiency of a player. A rally whose setter positions are unknown is left out and
// counted as excluded. Nothing is invented.

import { validateRotationsData, type MatchupRotationsData, type RallyCount } from '../../core/stats/exchange';
import { matchSequenceOf, type MatchSequence, type SequenceRally } from '../../core/stats/sequence';
import type { ArchivePlayer } from '../../exchange/zrv';
import type { LineupFact, MatchRoleFacts } from '../../core/team/infer-roles';
import type { Role } from '../../core/roles';
import type { TeamSide } from './common';
import { parseDataVolleyFile } from './parser';
import type { ParsedDataVolleyMatch } from './types';

export type DvwErrorCode = 'notDvw' | 'notTiebreak' | 'refertoFailed' | 'noSetter' | 'noRallies' | 'damaged';
export class DvwError extends Error {
  constructor(public code: DvwErrorCode) { super(code); }
}

/** `label` names the origin in the import preview; it defaults to the Data Volley file. */
export interface DvwFile { match: ParsedDataVolleyMatch; names: Record<TeamSide, string>; label?: string }

const POS = [1, 2, 3, 4, 5, 6] as const;
const isPos = (v: number | undefined): v is 1 | 2 | 3 | 4 | 5 | 6 => v !== undefined && Number.isInteger(v) && v >= 1 && v <= 6;

/** Parses the bytes (or text) of a .dvw. Throws DvwError('notDvw') when it is not a Data Volley scout file. */
export function readDvw(input: Uint8Array | string): DvwFile {
  let match: ParsedDataVolleyMatch;
  try { match = parseDataVolleyFile(input); } catch { throw new DvwError('damaged'); }
  const home = match.teams.find((t) => t.side === 'home');
  const away = match.teams.find((t) => t.side === 'away');
  if (!home || !away || match.scoutRows.length === 0) throw new DvwError('notDvw');
  return { match, names: { home: home.name, away: away.name } };
}

/** Counts the rallies of one team of the file. */
export function dvwRotations(file: DvwFile, side: TeamSide, appVersion = ''): MatchupRotationsData {
  const bp = new Map<number, RallyCount>();
  const cp = new Map<number, RallyCount>();
  const sets = new Set<number>();
  let used = 0;
  let excluded = 0;
  const bump = (m: Map<number, RallyCount>, p: number, won: boolean): void => {
    const c = m.get(p) ?? { rallies: 0, won: 0 };
    c.rallies += 1;
    if (won) c.won += 1;
    m.set(p, c);
  };
  // The serve opens a rally; the next point row closes it.
  let open: { server: TeamSide; home: number | undefined; away: number | undefined; set: number | undefined } | null = null;
  for (const row of file.match.scoutRows) {
    if (row.type === 'touch' && row.skill === 'serve') {
      open = { server: row.teamSide, home: row.lineup.homeSetterPosition, away: row.lineup.awaySetterPosition, set: row.setNumber };
    } else if (row.type === 'point') {
      if (!open) { excluded += 1; continue; }
      const mine = side === 'home' ? open.home : open.away;
      if (!isPos(mine)) { excluded += 1; open = null; continue; }
      bump(open.server === side ? bp : cp, mine, row.pointWinnerSide === side);
      used += 1;
      if (open.set !== undefined) sets.add(open.set);
      open = null;
    }
  }
  if (used === 0) throw new DvwError('noRallies');
  const empty = (): RallyCount => ({ rallies: 0, won: 0 });
  const data: MatchupRotationsData = {
    format: 'matchup-rotations', version: 1,
    source: { app: file.label ?? 'Data Volley (.dvw)', version: appVersion || 'file', exportedAt: new Date().toISOString() },
    team: { name: file.names[side], system: '5-1' },
    sample: { matches: 1, sets: sets.size, rallies: used, excludedRallies: excluded },
    rotations: POS.map((p) => ({ setterPosition: p, bp: { ...(bp.get(p) ?? empty()) }, cp: { ...(cp.get(p) ?? empty()) } })),
  };
  const checked = validateRotationsData(data);
  if (!checked.ok) throw new DvwError('damaged');
  return checked.data;
}

/** The order of the rallies of one team of the file: set starts, service turns, serves in a row per server. */
export function dvwSequence(file: DvwFile, side: TeamSide): MatchSequence | null {
  const rallies: SequenceRally[] = [];
  let open: SequenceRally | null = null;
  for (const row of file.match.scoutRows) {
    if (row.type === 'touch' && row.skill === 'serve') {
      const P = side === 'home' ? row.lineup.homeSetterPosition : row.lineup.awaySetterPosition;
      const serving = row.teamSide === side;
      open = { set: row.setNumber ?? 0, P: isPos(P) ? P : null, serving, server: serving && row.playerNumber !== undefined ? String(row.playerNumber) : null };
    } else if (row.type === 'point' && open) {
      rallies.push(open);
      open = null;
    }
  }
  return matchSequenceOf(rallies);
}

/** Players of one team of the file (number and name): only for the user's check, no statistic is read from them. */
export function dvwPlayers(file: DvwFile, side: TeamSide): ArchivePlayer[] {
  return file.match.players
    .filter((p) => p.side === side)
    .map((p) => ({ number: String(p.jerseyNumber), name: p.displayName, ...(p.isLibero || p.role === 'libero' ? { libero: true } : {}) }))
    .sort((a, b) => Number(a.number) - Number(b.number));
}

const DECLARED: Partial<Record<string, Exclude<Role, 'libero'>>> = { setter: 'setter', opposite: 'opposite', outside: 'outside1', middle: 'middle1' };

/**
 * What a Data Volley or Tiebreak file says about the roles of one team: the starting six of each set (the players in court
 * positions 1-6 at the first serve of the set, the order of the scoresheet columns I-VI) with the setter on court (the player in
 * setter number or the setter position the file gives), and the roles written in the roster of the file. Read by core/team/infer-roles.
 */
export function dvwRoleFacts(file: DvwFile, side: TeamSide): MatchRoleFacts {
  const lineups: LineupFact[] = [];
  const seen = new Set<number>();
  for (const row of file.match.scoutRows) {
    const set = row.setNumber;
    // the first serve of the set: the rows before it (lineup, setter position) can still carry the values of the previous set
    if (set === undefined || seen.has(set) || row.type !== 'touch' || row.skill !== 'serve') continue;
    const nums = side === 'home' ? row.lineup.home : row.lineup.away;
    const pos = side === 'home' ? row.lineup.homeSetterPosition : row.lineup.awaySetterPosition;
    const number = side === 'home' ? row.lineup.homeSetterNumber : row.lineup.awaySetterNumber;
    if (nums.length !== 6) continue;
    seen.add(set);
    const six = nums.map(String);
    const named = number !== undefined && six.includes(String(number)) ? String(number) : null;
    lineups.push({ six, setter: named ?? (isPos(pos) ? six[pos - 1]! : null) });
  }
  const declared: Record<string, Exclude<Role, 'libero'>> = {};
  for (const p of file.match.players) {
    const role = p.side === side && !p.isLibero && p.role ? DECLARED[p.role] : undefined;
    if (role) declared[String(p.jerseyNumber)] = role;
  }
  return { lineups, liberoFor: [], ...(Object.keys(declared).length > 0 ? { declared } : {}) };
}
