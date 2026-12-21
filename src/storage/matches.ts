// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The archive of matches (rally counts per match and team) and the table of names: which name written in a file is
// which team of MatchUp. Everything stays on the device. Every call resolves even when storage is blocked. What is read
// back is validated again with the contract: a damaged record is dropped.

import { isIsoDate, isSameMatch, normName, playedOnOf, type MatchRecord, type MatchSource } from '../core/stats/archive';
import { sanitizeSequence, type MatchSequence } from '../core/stats/sequence';
import { validateRotationsData, type MatchupRotationsData } from '../core/stats/exchange';
import { notifyStorageError, openDatabase, readSetting, writeSetting } from './db';

const ALIASES_KEY = 'teamAliases';
const SOURCES: readonly MatchSource[] = ['dvw', 'tiebreak', 'referto', 'zrv', 'json', 'manual', 'earlier'];

export const newMatchId = (): string => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);
/** Typed counts: one record per team, replaced by the next ones. */
export const manualId = (teamId: string): string => `manual:${teamId}`;

/** A record read from the store, or null when it is not valid. */
export function sanitizeMatch(raw: unknown): MatchRecord | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const checked = validateRotationsData(r.data);
  if (!checked.ok || typeof r.id !== 'string' || !r.id) return null;
  const sequence = sanitizeSequence(r.sequence);
  const name = typeof r.teamName === 'string' && r.teamName.trim() ? r.teamName : checked.data.team.name;
  return {
    id: r.id,
    teamId: typeof r.teamId === 'string' && r.teamId ? r.teamId : null,
    teamName: name,
    opponentName: typeof r.opponentName === 'string' && r.opponentName ? r.opponentName : null,
    ...(typeof r.championship === 'string' && r.championship.trim() ? { championship: r.championship.trim().slice(0, 120) } : {}),
    source: SOURCES.includes(r.source as MatchSource) ? (r.source as MatchSource) : 'json',
    playedOn: isIsoDate(r.playedOn) ? r.playedOn : null,
    importedAt: typeof r.importedAt === 'string' ? r.importedAt : '',
    data: checked.data,
    ...(sequence ? { sequence } : {}),
  };
}

/** Before the archive the counts were one entry per team under the setting "stats": they become one match each, with the date
 *  unknown, and the old entry is removed. A failure leaves the old entry where it is. */
async function migrateEarlier(): Promise<void> {
  const old = await readSetting<unknown>('stats');
  if (old === undefined) return;
  const db = await openDatabase();
  if (typeof old === 'object' && old !== null) {
    for (const [teamId, e] of Object.entries(old as Record<string, unknown>)) {
      const entry = (typeof e === 'object' && e !== null ? e : {}) as { data?: unknown; origin?: unknown; savedAt?: unknown };
      const checked = validateRotationsData(entry.data);
      if (!checked.ok) continue;
      const manual = entry.origin === 'manual';
      await db.put('matches', {
        id: manual ? manualId(teamId) : newMatchId(), teamId, teamName: checked.data.team.name, opponentName: null,
        source: manual ? 'manual' : 'earlier', playedOn: null, importedAt: typeof entry.savedAt === 'string' ? entry.savedAt : '', data: checked.data,
      });
    }
  }
  await db.delete('settings', 'stats');
}

export async function listMatches(): Promise<MatchRecord[]> {
  try {
    await migrateEarlier();
    const all = await (await openDatabase()).getAll('matches');
    return all.map(sanitizeMatch).filter((m): m is MatchRecord => m !== null);
  } catch { return []; }
}

export async function saveMatch(record: MatchRecord): Promise<boolean> {
  try { await (await openDatabase()).put('matches', record); return true; } catch { notifyStorageError(); return false; }
}
export async function deleteMatch(id: string): Promise<boolean> {
  try { await (await openDatabase()).delete('matches', id); return true; } catch { notifyStorageError(); return false; }
}

/** The archived match that looks like this one (same day, name and counts), if any. */
export async function findSameMatch(record: MatchRecord): Promise<MatchRecord | undefined> {
  return (await listMatches()).find((m) => m.id !== record.id && isSameMatch(m, record));
}

/** Puts a match in the archive. When it is already there (same match), `onDuplicate` decides: 'replace' puts it in the place of the
 *  other, 'skip' leaves the archive as it was. Returns what happened. */
export async function addMatch(record: MatchRecord, onDuplicate: 'replace' | 'skip' | 'ask' = 'ask'): Promise<'saved' | 'replaced' | 'duplicate' | 'skipped' | 'failed'> {
  const same = await findSameMatch(record);
  if (same && onDuplicate === 'ask') return 'duplicate';
  // A match imported before the sequences were read (or read less well) gets them now: same counts, more data.
  const adds = same !== undefined && record.sequence !== undefined && JSON.stringify(same.sequence ?? null) !== JSON.stringify(record.sequence);
  if (same && onDuplicate === 'skip' && !adds) return 'skipped';
  if (same) await deleteMatch(same.id);
  return (await saveMatch(record)) ? (same ? 'replaced' : 'saved') : 'failed';
}

export type Aliases = Record<string, string>;
export async function loadAliases(): Promise<Aliases> {
  const raw = await readSetting<unknown>(ALIASES_KEY);
  const out: Aliases = {};
  if (typeof raw === 'object' && raw !== null) for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (k && typeof v === 'string' && v) out[k] = v;
  return out;
}
export const saveAliases = (aliases: Aliases): Promise<boolean> => writeSetting(ALIASES_KEY, aliases);
/** The team a name of a file is matched to, or null. */
export const teamOfName = (aliases: Aliases, name: string): string | null => aliases[normName(name)] ?? null;

/** Matches a name to a team: the aliases are the user's decision, the records with that name that were waiting get the team too. */
export async function matchName(name: string, teamId: string): Promise<void> {
  const key = normName(name);
  if (!key) return;
  await saveAliases({ ...(await loadAliases()), [key]: teamId });
  for (const m of await listMatches()) if (m.teamId === null && normName(m.teamName) === key) await saveMatch({ ...m, teamId });
}
/** Removes the match of a name with a team: the records of that name wait again, out of every analysis. */
export async function unmatchName(name: string): Promise<void> {
  const key = normName(name);
  const aliases = await loadAliases();
  const teamId = aliases[key];
  delete aliases[key];
  await saveAliases(aliases);
  if (teamId) for (const m of await listMatches()) if (m.teamId === teamId && normName(m.teamName) === key && m.source !== 'manual') await saveMatch({ ...m, teamId: null });
}

/** A new record for counts read or typed for a team. The date is the one of the counts, when they carry a single day. */
export function makeRecord(teamId: string | null, data: MatchupRotationsData, source: MatchSource, extra: { playedOn?: string | null; opponentName?: string | null; sequence?: MatchSequence | null; championship?: string | null } = {}): MatchRecord {
  return {
    id: source === 'manual' && teamId ? manualId(teamId) : newMatchId(), teamId, teamName: data.team.name, opponentName: extra.opponentName ?? null,
    source, playedOn: extra.playedOn !== undefined ? extra.playedOn : playedOnOf(data), importedAt: new Date().toISOString(), data,
    ...(extra.sequence ? { sequence: extra.sequence } : {}),
    ...(extra.championship && extra.championship.trim() ? { championship: extra.championship.trim() } : {}),
  };
}
