// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Archive of observed rally counts, one record per match and per team. Pure TypeScript: no storage, no DOM.
// Counts of several matches are summed (a rate is always won / rallies, computed by the reader), never averaged
// as rates. Nothing is estimated here: the sample size always travels with the sum.

import type { MatchRoleFacts } from '../team/infer-roles';
import type { MatchSequence } from './sequence';
import type { MatchupRotationsData, PairingCounts, RallyCount, RotationCounts } from './exchange';

export type MatchSource = 'dvw' | 'tiebreak' | 'referto' | 'zrv' | 'json' | 'manual' | 'earlier';

export interface MatchRecord {
  id: string;
  /** Team of MatchUp the counts belong to; null while the name written in the file is not matched to a team. */
  teamId: string | null;
  /** The name as written in the file (the key of the aliases). */
  teamName: string;
  opponentName: string | null;
  /** The championship written in the file (league of Data Volley and Tiebreak, "campionato" of the scoresheet), when there is one. */
  championship?: string | null;
  /** The numbers and names written in the file for this team (no statistic is read from them): to fill the roster. */
  players?: ReadonlyArray<{ number: string; name: string; libero?: boolean }>;
  /** Lineups of the sets with the setter, and the numbers the libero went in for: to propose the roles of the roster. */
  roleFacts?: MatchRoleFacts;
  source: MatchSource;
  /** YYYY-MM-DD, or null when the date is not known. */
  playedOn: string | null;
  importedAt: string;
  data: MatchupRotationsData;
  /** Time of the last change on any device (ISO), for the cloud synchronisation; absent in records saved before: importedAt. */
  updatedAt?: string;
  /** Set starts, service turns and serves in a row, when the file had the rallies one by one (every format but the typed counts and the JSON). */
  sequence?: MatchSequence;
}

/** Lower case, no accents, only letters and digits separated by one space: the key to compare names. */
export const normName = (name: string): string =>
  name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export const isIsoDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

/** A date written in a file as YYYY-MM-DD, YYYY/MM/DD or day first (DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY), as YYYY-MM-DD; null when it
 *  is not a real date. Day first is the convention of the Italian files: the user sees the result and can change it. */
export function isoDateOf(text: string | undefined | null): string | null {
  const m = /^\s*(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\s*$/.exec(text ?? '') ?? (() => { const d = /^\s*(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\s*$/.exec(text ?? ''); return d ? [d[0], d[3]!, d[2]!, d[1]!] : null; })();
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  return `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** The date of a single match carried by the counts (a period whose two ends are the same day), else null. */
export function playedOnOf(data: MatchupRotationsData): string | null {
  const from = data.period?.from;
  const to = data.period?.to;
  return isIsoDate(from) && (to === undefined || to === from) ? from : null;
}

/** Same match imported twice: same day, same team name and the same counts in every rotation. Typed counts never match. */
export function fingerprint(r: Pick<MatchRecord, 'playedOn' | 'teamName' | 'source' | 'data'>): string | null {
  if (r.source === 'manual') return null;
  const cells = r.data.rotations.map((x) => `${x.setterPosition}:${x.bp.rallies}/${x.bp.won}:${x.cp.rallies}/${x.cp.won}`).join(',');
  return `${r.playedOn ?? '?'}|${normName(r.teamName)}|${cells}`;
}

export const isSameMatch = (a: MatchRecord, b: MatchRecord): boolean => {
  const fa = fingerprint(a);
  return fa !== null && fa === fingerprint(b);
};

/** The championship of a match as a key: the name as written, '' when the file did not say. */
export const championshipOf = (r: Pick<MatchRecord, 'championship'>): string => r.championship?.trim() ?? '';
/** The matches of the championships chosen by the coach ('' = not written in the file). Nothing chosen: the championship with the
 *  most matches only, never a sum of championships the coach did not choose. */
export function inChampionships(records: readonly MatchRecord[], championships: readonly string[] | undefined): MatchRecord[] {
  const chosen = championships ?? championshipsOfTeam(records).slice(0, 1);
  return records.filter((r) => chosen.includes(championshipOf(r)));
}
/** The championships of the matches of a team, the ones with more matches first. */
export function championshipsOfTeam(records: readonly MatchRecord[]): string[] {
  const count = new Map<string, number>();
  for (const r of records) count.set(championshipOf(r), (count.get(championshipOf(r)) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([c]) => c);
}

/** Which reading of a match to keep when the same match comes from more files: a scout (Data Volley, Tiebreak) sees every rally
 *  with who served and who scored, the Referto Volley archive rebuilds them, the scoresheet PDF is read here. Lower is better. */
export const SOURCE_RANK: Record<MatchSource, number> = { dvw: 0, tiebreak: 0, zrv: 1, referto: 2, json: 3, earlier: 4, manual: 5 };

/**
 * A match of the archive that looks like the same match read from another file: same team, same day and, when both files say it,
 * the same opponent; the counts can differ (each format rebuilds the rallies its own way). Not the same match imported twice
 * (isSameMatch) and never typed counts or a match without a date. Only a suspicion: the coach says whether it is the same.
 */
export function similarMatch(records: readonly MatchRecord[], r: MatchRecord): MatchRecord | undefined {
  if (r.playedOn === null || r.source === 'manual') return undefined;
  const sameTeam = (x: MatchRecord) => (x.teamId !== null && x.teamId === r.teamId) || normName(x.teamName) === normName(r.teamName);
  const sameOpp = (x: MatchRecord) => !x.opponentName || !r.opponentName || normName(x.opponentName) === normName(r.opponentName);
  return records.find((x) => x.id !== r.id && x.source !== 'manual' && x.playedOn === r.playedOn && sameTeam(x) && sameOpp(x) && !isSameMatch(x, r));
}

const add = (a: RallyCount, b: RallyCount): RallyCount => ({ rallies: a.rallies + b.rallies, won: a.won + b.won });

/** Sum of the counts of the records, as one dataset. One record is returned unchanged; none gives null. */
export function sumRotations(records: readonly MatchRecord[], name?: string): MatchupRotationsData | null {
  if (records.length === 0) return null;
  if (records.length === 1) return records[0]!.data;
  const rotations: RotationCounts[] = ([1, 2, 3, 4, 5, 6] as const).map((p) => {
    let bp: RallyCount = { rallies: 0, won: 0 };
    let cp: RallyCount = { rallies: 0, won: 0 };
    let turns = 0;
    let allTurns = true;
    for (const r of records) {
      const row = r.data.rotations.find((x) => x.setterPosition === p);
      if (!row) continue;
      bp = add(bp, row.bp); cp = add(cp, row.cp);
      if (row.bp.turns === undefined) allTurns = false; else turns += row.bp.turns;
    }
    return { setterPosition: p, bp: allTurns ? { ...bp, turns } : bp, cp };
  });
  // Pairings only when every record has them: a partial sum would look like the whole.
  let pairings: PairingCounts[] | undefined;
  if (records.every((r) => r.data.pairings && r.data.pairings.length > 0)) {
    const m = new Map<string, PairingCounts>();
    for (const r of records) for (const q of r.data.pairings!) {
      const k = `${q.own}:${q.opponent}`;
      const cur = m.get(k);
      m.set(k, cur ? { own: q.own, opponent: q.opponent, bp: add(cur.bp, q.bp), cp: add(cur.cp, q.cp) } : { own: q.own, opponent: q.opponent, bp: { ...q.bp }, cp: { ...q.cp } });
    }
    pairings = [...m.values()].sort((a, b) => a.own - b.own || a.opponent - b.opponent);
  }
  const dates = records.map((r) => r.playedOn).filter(isIsoDate).sort();
  const excluded = records.reduce((t, r) => t + (r.data.sample.excludedRallies ?? 0), 0);
  const sum = (pick: (d: MatchupRotationsData) => number): number => records.reduce((t, r) => t + pick(r.data), 0);
  return {
    format: 'matchup-rotations', version: 1,
    source: { app: 'MatchUp (archive)', version: '1', exportedAt: records.map((r) => r.importedAt).sort().at(-1) ?? '' },
    team: { name: name ?? records[0]!.data.team.name, ...(records.every((r) => r.data.team.system === '5-1') ? { system: '5-1' as const } : {}) },
    ...(dates.length ? { period: { from: dates[0]!, to: dates.at(-1)! } } : {}),
    sample: {
      matches: sum((d) => d.sample.matches), sets: sum((d) => d.sample.sets), rallies: sum((d) => d.sample.rallies),
      ...(excluded > 0 ? { excludedRallies: excluded } : {}),
      ...(records.every((r) => r.data.sample.reconstructed === true) ? { reconstructed: true } : {}),
    },
    rotations,
    ...(pairings ? { pairings } : {}),
  };
}

/** The most recent `last` records (null = all). Records without a date follow the dated ones, newest import first. */
export function latestMatches(records: readonly MatchRecord[], last: number | null): MatchRecord[] {
  const ordered = [...records].sort((a, b) => {
    if (a.playedOn && b.playedOn) return b.playedOn.localeCompare(a.playedOn) || b.importedAt.localeCompare(a.importedAt);
    if (a.playedOn) return -1;
    if (b.playedOn) return 1;
    return b.importedAt.localeCompare(a.importedAt);
  });
  return last === null ? ordered : ordered.slice(0, Math.max(0, last));
}

/** A name of the archive that probably is a team of MatchUp: the same name once normalised, or one inside the other
 *  (at least 4 letters). Only a suggestion: the user confirms it, nothing is matched by itself. */
export function suggestTeam(name: string, teams: readonly { id: string; name: string }[]): string | null {
  const n = normName(name);
  if (!n) return null;
  const exact = teams.filter((t) => normName(t.name) === n);
  if (exact.length === 1) return exact[0]!.id;
  const near = teams.filter((t) => { const m = normName(t.name); return m.length >= 4 && n.length >= 4 && (m.includes(n) || n.includes(m)); });
  return exact.length === 0 && near.length === 1 ? near[0]!.id : null;
}

/** The records of one team, with the team's name on the sum. */
export const recordsOfTeam = (records: readonly MatchRecord[], teamId: string): MatchRecord[] => records.filter((r) => r.teamId === teamId);
