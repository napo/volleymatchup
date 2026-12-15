// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Italian scoresheet (referto di gara, PDF) to the "matchup-rotations" counts. The reading of the PDF is the parser of
// analisirefertogara (copied in src/vendor/referto, see scripts/sync-referto.mjs); the court state of every rally
// (who is where, who serves, the setter's position P) is computed by the same rally-state.js that Referto Volley uses.
// The scoresheet does not say who the setter is: the user says it (one setter per team for the match), and a rally in
// which that setter is not on court, or whose court state is not reliable, is left out and counted as excluded.
// Only rallies are counted; nothing is read as individual efficiency. Valid for the Italian (FIPAV) scoresheets.

import { isoDateOf } from '../../core/stats/archive';
import { validateRotationsData, type MatchupRotationsData, type RallyCount } from '../../core/stats/exchange';
import type { ArchivePlayer } from '../../exchange/zrv';
import type { RefertoMatch, RefertoTeam } from '../../vendor/referto/parser-api';
import { setStates } from '../../vendor/referto/rally-state.js';
import type { TeamSide } from '../datavolley/common';
import { DvwError } from '../datavolley/rotations';
import type { SideFile } from '../side-file';

export const REFERTO_LABEL = 'Referto di gara (PDF, Italia)';

const POS = [1, 2, 3, 4, 5, 6] as const;
const teamOf = (side: TeamSide): RefertoTeam => (side === 'home' ? 'own' : 'other');
const LIBERO = /\s-\s*L[12]?\s*$/i;
const rosterOf = (m: RefertoMatch, side: TeamSide) => (side === 'home' ? m.roster : m.opponentRoster);

/** Players of one team, without the libero (who cannot be the setter), for the roster check and the setter choice. */
function players(match: RefertoMatch, side: TeamSide, withLibero: boolean): ArchivePlayer[] {
  return rosterOf(match, side)
    .filter((p) => withLibero || !LIBERO.test(p.name))
    .map((p) => ({ number: String(p.number), name: p.name.replace(LIBERO, '').trim() }))
    .sort((a, b) => Number(a.number) - Number(b.number));
}

/** The match with the given jersey number marked as the setter of the team (the "p" mark of the scoresheet). */
function withSetter(match: RefertoMatch, side: TeamSide, setter: string | undefined): RefertoMatch {
  const mark = (roster: RefertoMatch['roster']) => roster.map((p) => ({ ...p, isSetter: setter !== undefined && String(p.number) === setter }));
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

/** The scoresheet as a two-team file for the Statistics screen. */
export function refertoFile(match: RefertoMatch): SideFile {
  return {
    names: { home: match.team, away: match.opponent },
    date: isoDateOf(match.date),
    read: (side, setter) => refertoRotations(match, side, setter),
    players: (side) => players(match, side, true),
    setterChoices: (side) => players(match, side, false),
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
