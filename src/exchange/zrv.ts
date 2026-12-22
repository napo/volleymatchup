// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Referto Volley archive (.zrv): reads csv/rally.csv and csv/gare.csv and turns the rallies of one team
// into the "matchup-rotations" counts (docs/data-exchange.md). Only rallies are counted: rallies played
// and won, per setter position, serving (BP) and receiving (CP). Reference: Referto Volley (analisirefertogara)
// archive format 2, whose own README describes these columns. Rallies the archive marks as not reliably
// rebuilt, or without the setter position (P) of the team, are left out and counted as excluded.
// Nothing here reads points per turn or the share of BP points, and nothing is read as individual efficiency.

import type { LineupFact, MatchRoleFacts } from '../core/team/infer-roles';
import { validateRotationsData, type MatchupRotationsData, type RallyCount } from '../core/stats/exchange';
import { isoDateOf } from '../core/stats/archive';
import { matchSequenceOf, type MatchSequence, type SequenceRally } from '../core/stats/sequence';
import { listEntries, readEntry, ZipError } from './zip';

export type ZrvSide = 'own' | 'other';
export type ZrvErrorCode = 'notZip' | 'unsupported' | 'tooLarge' | 'missing' | 'damaged' | 'noRallies' | 'badColumns';
export class ZrvError extends Error {
  constructor(public code: ZrvErrorCode) { super(code); }
}

/** CSV of Referto Volley: ';' separator, optional BOM, quotes with doubled quotes, CRLF. */
export function parseCsv(text: string): string[][] {
  const t = text.replace(/^﻿/, '');
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < t.length; i += 1) {
    const c = t[i]!;
    if (quoted) {
      if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false; } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ';') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row); }
  return rows.filter((r) => r.length > 1 || (r[0] ?? '') !== '');
}

type Table = { col: (name: string) => number; rows: string[][] };
const table = (text: string): Table => {
  const all = parseCsv(text);
  const head = all[0] ?? [];
  return { col: (n) => head.indexOf(n), rows: all.slice(1) };
};

const POS = [1, 2, 3, 4, 5, 6] as const;
const isPos = (s: string | undefined): s is '1' | '2' | '3' | '4' | '5' | '6' => !!s && /^[1-6]$/.test(s.trim());

export interface ZrvSummary { teamNames: string[]; matches: number }

/** Counts the rallies of one side. Exported for tests: it takes the two CSV texts. */
export function dataFromCsv(rallyCsv: string, gareCsv: string | null, side: ZrvSide, appVersion = ''): MatchupRotationsData {
  return dataFromTables(table(rallyCsv), gareCsv ? table(gareCsv) : null, side, appVersion);
}

/** Counts of one side from the parsed tables; `r` can hold the rallies of one match only. */
function dataFromTables(r: Table, g: Table | null, side: ZrvSide, appVersion: string, date: string | null = null): MatchupRotationsData {
  const need = ['gara_id', 'set', 'vinto_da', 'fase', 'P_squadra', 'P_avversaria', 'ricostruzione_affidabile'];
  const ix = Object.fromEntries(need.map((n) => [n, r.col(n)])) as Record<string, number>;
  if (need.some((n) => ix[n]! < 0)) throw new ZrvError('badColumns');
  const mine = side === 'own' ? 'squadra' : 'avversaria';
  const pCol = side === 'own' ? ix.P_squadra! : ix.P_avversaria!;
  const bp = new Map<number, RallyCount>(), cp = new Map<number, RallyCount>();
  const matches = new Set<string>(), sets = new Set<string>();
  let used = 0, excluded = 0;
  const bump = (m: Map<number, RallyCount>, p: number, won: boolean): void => { const c = m.get(p) ?? { rallies: 0, won: 0 }; c.rallies += 1; if (won) c.won += 1; m.set(p, c); };
  for (const row of r.rows) {
    const p = row[pCol];
    if (row[ix.ricostruzione_affidabile!] !== 'si' || !isPos(p)) { excluded += 1; continue; }
    const phaseOwn = row[ix.fase!];
    if (phaseOwn !== 'BP' && phaseOwn !== 'CP') { excluded += 1; continue; }
    // The phase of the file is seen from the analysed team ("squadra"): for the other team it is the opposite one.
    const serving = side === 'own' ? phaseOwn === 'BP' : phaseOwn === 'CP';
    const won = row[ix.vinto_da!] === mine;
    bump(serving ? bp : cp, Number(p), won);
    used += 1;
    matches.add(row[ix.gara_id!]!); sets.add(row[ix.gara_id!] + '/' + row[ix.set!]);
  }
  if (used === 0) throw new ZrvError('noRallies');
  // Team name: the most frequent in gare.csv for that side.
  let name = side === 'own' ? 'Squadra analizzata' : 'Avversaria';
  if (g) {
    const nc = g.col(side === 'own' ? 'squadra' : 'avversaria'), ic = g.col('gara_id');
    const count = new Map<string, number>();
    for (const row of g.rows) if (nc >= 0 && matches.has(row[ic] ?? '') && row[nc]) count.set(row[nc]!, (count.get(row[nc]!) ?? 0) + 1);
    const best = [...count.entries()].sort((a, b) => b[1] - a[1])[0];
    if (best) name = best[0];
  }
  const empty = (): RallyCount => ({ rallies: 0, won: 0 });
  const data: MatchupRotationsData = {
    format: 'matchup-rotations', version: 1,
    source: { app: 'Referto Volley (.zrv)', version: appVersion || 'archive v2', exportedAt: new Date().toISOString() },
    team: { name, system: '5-1' },
    sample: { matches: matches.size, sets: sets.size, rallies: used, excludedRallies: excluded, reconstructed: true },
    ...(date ? { period: { from: date, to: date } } : {}),
    rotations: POS.map((p) => ({ setterPosition: p, bp: { ...(bp.get(p) ?? empty()) }, cp: { ...(cp.get(p) ?? empty()) } })),
  };
  const checked = validateRotationsData(data);
  if (!checked.ok) throw new ZrvError('damaged');
  return checked.data;
}

/** Reads a .zrv: needs csv/rally.csv; csv/gare.csv is used for the team name when present. */
export async function readZrv(bytes: Uint8Array, side: ZrvSide): Promise<MatchupRotationsData> {
  const both = await readZrvSides(bytes);
  const d = both[side];
  if (d instanceof Error) throw d;
  return d;
}

/** Both teams of an archive, decompressed once (a large archive takes time): the counts, or the error of that team. */
export async function readZrvSides(bytes: Uint8Array): Promise<Record<ZrvSide, MatchupRotationsData | Error>> {
  try {
    const entries = listEntries(bytes);
    const dec = new TextDecoder();
    const rally = dec.decode(await readEntry(bytes, entries, 'csv/rally.csv'));
    const gare = entries.has('csv/gare.csv') ? dec.decode(await readEntry(bytes, entries, 'csv/gare.csv')) : null;
    let version = '';
    if (entries.has('archivio.json')) {
      try { const a = JSON.parse(dec.decode(await readEntry(bytes, entries, 'archivio.json'))) as { version?: number; app?: { version?: string } }; version = `archive v${a.version ?? '?'}${a.app?.version ? ', app ' + a.app.version : ''}`; } catch { /* the name and version are only informative */ }
    }
    const one = (side: ZrvSide): MatchupRotationsData | Error => {
      try { return dataFromCsv(rally, gare, side, version); } catch (e) { return e instanceof ZrvError ? e : e instanceof Error ? e : new ZrvError('damaged'); }
    };
    return { own: one('own'), other: one('other') };
  } catch (e) {
    if (e instanceof ZipError || e instanceof ZrvError) throw new ZrvError(e.code);
    throw e;
  }
}

export interface ArchivePlayer { number: string; name: string; /** Marked as libero in the file. */ libero?: boolean }

/** The players listed for one team in csv/atleti.csv. Only for the user's check: no statistic is read from them. */
export function playersFromCsv(atletiCsv: string, side: ZrvSide): ArchivePlayer[] {
  const t = table(atletiCsv);
  const sideCol = t.col('squadra'), numCol = t.col('numero'), nameCol = t.col('nome');
  if (sideCol < 0 || numCol < 0) return [];
  const want = side === 'own' ? 'squadra' : 'avversaria';
  const byNumber = new Map<string, string>();
  for (const row of t.rows) {
    const n = (row[numCol] ?? '').trim();
    if (row[sideCol] !== want || !/^\d{1,3}$/.test(n)) continue;
    if (!byNumber.has(n) || !byNumber.get(n)) byNumber.set(n, nameCol >= 0 ? (row[nameCol] ?? '').trim() : '');
  }
  return [...byNumber.entries()].map(([number, name]) => ({ number, name })).sort((a, b) => Number(a.number) - Number(b.number));
}

export async function readZrvPlayers(bytes: Uint8Array, side: ZrvSide): Promise<ArchivePlayer[]> {
  try {
    const entries = listEntries(bytes);
    if (!entries.has('csv/atleti.csv')) return [];
    return playersFromCsv(new TextDecoder().decode(await readEntry(bytes, entries, 'csv/atleti.csv')), side);
  } catch {
    return [];
  }
}

export interface RosterCheck { both: string[]; onlyArchive: ArchivePlayer[]; onlyTeam: string[] }

/** Compares the jersey numbers of the archive with those of the team chosen in MatchUp. A hint, never a rule. */
export function compareRosters(archive: readonly ArchivePlayer[], teamJerseys: readonly string[]): RosterCheck {
  const mine = new Set(teamJerseys.map((j) => j.trim()));
  const theirs = new Set(archive.map((p) => p.number));
  return {
    both: archive.filter((p) => mine.has(p.number)).map((p) => p.number),
    onlyArchive: archive.filter((p) => !mine.has(p.number)),
    onlyTeam: [...mine].filter((j) => j && !theirs.has(j)).sort((a, b) => Number(a) - Number(b)),
  };
}


/** One match of an archive: its date, championship and team names from csv/gare.csv, and the counts of each team (or the error). */
export interface ZrvMatch {
  garaId: string;
  date: string | null;
  championship: string | null;
  names: Record<ZrvSide, string>;
  own: MatchupRotationsData | ZrvErrorCode;
  other: MatchupRotationsData | ZrvErrorCode;
  /** Set starts, service turns and serves in a row of each team, from the rallies in order (null when the columns are missing). */
  sequence: Record<ZrvSide, MatchSequence | null>;
  /** The numbers and names of each team in this match (csv/atleti.csv), for the roster: no statistic is read from them. */
  players: Record<ZrvSide, ArchivePlayer[]>;
  /** The lineup of each set (columns I..VI) with the setter, and the numbers the libero went in for: to propose the roles. */
  roleFacts: Record<ZrvSide, MatchRoleFacts>;
}

/** The order of the rallies of one side of a match: set, rally number, who serves and with which jersey, the setter position. */
function sequenceOfRows(r: Table, rows: readonly string[][], side: ZrvSide): MatchSequence | null {
  const [sc, rc, servC, numC] = [r.col('set'), r.col('rally'), r.col('al_servizio_squadra'), r.col('al_servizio_numero')];
  const pc = r.col(side === 'own' ? 'P_squadra' : 'P_avversaria');
  if (sc < 0 || servC < 0 || pc < 0) return null;
  const mine = side === 'own' ? 'squadra' : 'avversaria';
  const ordered = [...rows].sort((a, b) => Number(a[sc]) - Number(b[sc]) || (rc >= 0 ? Number(a[rc]) - Number(b[rc]) : 0));
  return matchSequenceOf(ordered.map((row): SequenceRally => {
    const serving = row[servC] === mine;
    const number = numC >= 0 ? (row[numC] ?? '').trim() : '';
    return { set: Number(row[sc]), P: isPos(row[pc]) ? Number(row[pc]) : null, serving, server: serving && /^\d{1,3}$/.test(number) ? String(Number(number)) : null };
  }));
}

/** The matches of an archive one by one, in the order of csv/rally.csv: each can then be dated, compared and deleted on its own. */
export function matchesFromCsv(rallyCsv: string, gareCsv: string | null, appVersion = '', atletiCsv: string | null = null, setCsv: string | null = null): ZrvMatch[] {
  const r = table(rallyCsv);
  // the players of each match and side, when the archive lists them with the match id
  const people = new Map<string, ArchivePlayer[]>();
  if (atletiCsv) {
    const a = table(atletiCsv);
    const [ai, si, ni, nmi, li] = [a.col('gara_id'), a.col('squadra'), a.col('numero'), a.col('nome'), a.col('libero')];
    if (ai >= 0 && si >= 0 && ni >= 0) for (const row of a.rows) {
      const n = (row[ni] ?? '').trim();
      if (!/^\d{1,3}$/.test(n)) continue;
      const key = `${row[ai] ?? ''}|${row[si] === 'avversaria' ? 'other' : 'own'}`;
      const list = people.get(key) ?? [];
      if (!list.some((p) => p.number === n)) list.push({ number: n, name: nmi >= 0 ? (row[nmi] ?? '').trim() : '', ...(li >= 0 && (row[li] ?? '').trim() ? { libero: true } : {}) });
      people.set(key, list);
    }
  }
  const g = gareCsv ? table(gareCsv) : null;
  const gc = r.col('gara_id');
  if (gc < 0) throw new ZrvError('badColumns');
  const byGara = new Map<string, string[][]>();
  for (const row of r.rows) { const id = row[gc] ?? ''; const list = byGara.get(id); if (list) list.push(row); else byGara.set(id, [row]); }
  const info = new Map<string, string[]>();
  const gi = g ? g.col('gara_id') : -1;
  if (g && gi >= 0) for (const row of g.rows) info.set(row[gi] ?? '', row);
  const cell = (id: string, name: string): string => { const c = g ? g.col(name) : -1; return c >= 0 ? (info.get(id)?.[c] ?? '').trim() : ''; };
  // lineups and libero changes per set (csv/set.csv), the setter from the first rally of the set (rally.csv)
  const st = setCsv ? table(setCsv) : null;
  const setRows = new Map<string, string[][]>();
  if (st && st.col('gara_id') >= 0) for (const row of st.rows) { const k = row[st.col('gara_id')] ?? ''; setRows.set(k, [...(setRows.get(k) ?? []), row]); }
  const roleFactsOf = (id: string, rows: readonly string[][], side: ZrvSide): MatchRoleFacts => {
    const suffix = side === 'own' ? 'squadra' : 'avversaria';
    const [fc, lc, sc] = st ? [st.col(`formazione_${suffix}`), st.col(`libero_${suffix}`), st.col('set')] : [-1, -1, -1];
    const [rs, pc] = [r.col('set'), r.col(`P_${suffix}`)];
    const lineups: LineupFact[] = [];
    const liberoFor: string[] = [];
    for (const row of setRows.get(id) ?? []) {
      const six = fc >= 0 ? (row[fc] ?? '').trim().split(/\s+/).filter(Boolean) : [];
      const first = rows.find((x) => (x[rs] ?? '') === (row[sc] ?? ''));
      const p = first && pc >= 0 ? Number(first[pc]) : NaN;
      const at = Number.isInteger(p) && p >= 1 && p <= 6 ? r.col(`${suffix}_posto${p}`) : -1;
      if (six.length === 6) lineups.push({ six, setter: at >= 0 && first ? ((first[at] ?? '').trim() || null) : null });
      for (const change of lc >= 0 ? (row[lc] ?? '').trim().split(/\s+/).filter(Boolean) : []) { const out = change.split('-')[0]; if (out && /^\d{1,3}$/.test(out)) liberoFor.push(out); }
    }
    return { lineups, liberoFor };
  };
  const out: ZrvMatch[] = [];
  for (const [id, rows] of byGara) {
    const date = isoDateOf(cell(id, 'data'));
    const one = (side: ZrvSide): MatchupRotationsData | ZrvErrorCode => {
      try { return dataFromTables({ col: r.col, rows }, g, side, appVersion, date); } catch (e) { return e instanceof ZrvError ? e.code : 'damaged'; }
    };
    const own = one('own'), other = one('other');
    out.push({
      garaId: id, date, championship: cell(id, 'campionato') || null,
      names: { own: cell(id, 'squadra') || (typeof own === 'string' ? '' : own.team.name), other: cell(id, 'avversaria') || (typeof other === 'string' ? '' : other.team.name) },
      own, other,
      sequence: { own: sequenceOfRows(r, rows, 'own'), other: sequenceOfRows(r, rows, 'other') },
      roleFacts: { own: roleFactsOf(id, rows, 'own'), other: roleFactsOf(id, rows, 'other') },
      players: { own: (people.get(`${id}|own`) ?? []).sort((x, y) => Number(x.number) - Number(y.number)), other: (people.get(`${id}|other`) ?? []).sort((x, y) => Number(x.number) - Number(y.number)) },
    });
  }
  return out;
}

/** The matches of an archive file (unzipped once). */
export async function readZrvMatches(bytes: Uint8Array): Promise<ZrvMatch[]> {
  try {
    const entries = listEntries(bytes);
    const dec = new TextDecoder();
    const rally = dec.decode(await readEntry(bytes, entries, 'csv/rally.csv'));
    const gare = entries.has('csv/gare.csv') ? dec.decode(await readEntry(bytes, entries, 'csv/gare.csv')) : null;
    const atleti = entries.has('csv/atleti.csv') ? dec.decode(await readEntry(bytes, entries, 'csv/atleti.csv')) : null;
    const sets = entries.has('csv/set.csv') ? dec.decode(await readEntry(bytes, entries, 'csv/set.csv')) : null;
    return matchesFromCsv(rally, gare, 'archive v2', atleti, sets);
  } catch (e) {
    if (e instanceof ZipError || e instanceof ZrvError) throw new ZrvError(e.code);
    throw e;
  }
}

/** The matches of an archive read in a worker, so the page does not freeze on a large file. Where there is no worker (tests, old
 *  browsers) the reading happens in the page. */
export function readZrvMatchesAsync(bytes: Uint8Array): Promise<ZrvMatch[]> {
  if (typeof Worker === 'undefined') return readZrvMatches(bytes);
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try { worker = new Worker(new URL('./zrv-worker.ts', import.meta.url), { type: 'module' }); }
    catch { readZrvMatches(bytes).then(resolve, reject); return; }
    worker.onmessage = (event: MessageEvent<{ ok: true; matches: ZrvMatch[] } | { ok: false; code: ZrvErrorCode }>) => {
      worker.terminate();
      const a = event.data;
      if (a.ok) resolve(a.matches); else reject(new ZrvError(a.code));
    };
    // the worker could not start or crashed: read in the page
    worker.onerror = () => { worker.terminate(); readZrvMatches(bytes).then(resolve, reject); };
    worker.postMessage(bytes);
  });
}
