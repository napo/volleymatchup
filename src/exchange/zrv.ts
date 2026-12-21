// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Referto Volley archive (.zrv): reads csv/rally.csv and csv/gare.csv and turns the rallies of one team
// into the "matchup-rotations" counts (docs/data-exchange.md). Only rallies are counted: rallies played
// and won, per setter position, serving (BP) and receiving (CP). Reference: Referto Volley (analisirefertogara)
// archive format 2, whose own README describes these columns. Rallies the archive marks as not reliably
// rebuilt, or without the setter position (P) of the team, are left out and counted as excluded.
// Nothing here reads points per turn or the share of BP points, and nothing is read as individual efficiency.

import { validateRotationsData, type MatchupRotationsData, type RallyCount } from '../core/stats/exchange';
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

const table = (text: string): { col: (name: string) => number; rows: string[][] } => {
  const all = parseCsv(text);
  const head = all[0] ?? [];
  return { col: (n) => head.indexOf(n), rows: all.slice(1) };
};

const POS = [1, 2, 3, 4, 5, 6] as const;
const isPos = (s: string | undefined): s is '1' | '2' | '3' | '4' | '5' | '6' => !!s && /^[1-6]$/.test(s.trim());

export interface ZrvSummary { teamNames: string[]; matches: number }

/** Counts the rallies of one side. Exported for tests: it takes the two CSV texts. */
export function dataFromCsv(rallyCsv: string, gareCsv: string | null, side: ZrvSide, appVersion = ''): MatchupRotationsData {
  const r = table(rallyCsv);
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
  if (gareCsv) {
    const g = table(gareCsv);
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

export interface ArchivePlayer { number: string; name: string }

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

/** Both teams of an archive read in a worker, so the page does not freeze on a large file. Where there is no worker (tests, old
 *  browsers) the reading happens in the page. */
export function readZrvSidesAsync(bytes: Uint8Array): Promise<Record<ZrvSide, MatchupRotationsData | Error>> {
  if (typeof Worker === 'undefined') return readZrvSides(bytes);
  return new Promise((resolve) => {
    let worker: Worker;
    try { worker = new Worker(new URL('./zrv-worker.ts', import.meta.url), { type: 'module' }); }
    catch { resolve(readZrvSides(bytes)); return; }
    const back = (x: { data?: MatchupRotationsData; error?: ZrvErrorCode }): MatchupRotationsData | Error => (x.data ? x.data : new ZrvError(x.error ?? 'damaged'));
    worker.onmessage = (event: MessageEvent<{ ok: boolean; own?: { data?: MatchupRotationsData; error?: ZrvErrorCode }; other?: { data?: MatchupRotationsData; error?: ZrvErrorCode }; code?: ZrvErrorCode }>) => {
      worker.terminate();
      const a = event.data;
      if (!a.ok) { const e = new ZrvError(a.code ?? 'damaged'); resolve({ own: e, other: e }); return; }
      resolve({ own: back(a.own ?? {}), other: back(a.other ?? {}) });
    };
    // the worker could not start or crashed: read in the page
    worker.onerror = () => { worker.terminate(); resolve(readZrvSides(bytes)); };
    worker.postMessage(bytes);
  });
}
