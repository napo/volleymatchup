// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The archive of matches (rally counts per match and team) and the table of names: which name written in a file is
// which team of MatchUp. Everything stays on the device. Every call resolves even when storage is blocked. What is read
// back is validated again with the contract: a damaged record is dropped.

import { ROTATING_ROLES, type Role } from '../core/roles';
import type { MatchRoleFacts } from '../core/team/infer-roles';
import { isIsoDate, isSameMatch, normName, playedOnOf, SOURCE_RANK, type MatchRecord, type MatchSource } from '../core/stats/archive';
import { sanitizeSequence, type MatchSequence } from '../core/stats/sequence';
import { validateRotationsData, type MatchupRotationsData } from '../core/stats/exchange';
import { changeTime, noteDeletion, notifyLocalChange, notifyStorageError, openDatabase, readSetting, writeSetting } from './db';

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
    ...(roleFactsOf(r.roleFacts) ? { roleFacts: roleFactsOf(r.roleFacts)! } : {}),
    ...(Array.isArray(r.players) ? { players: (r.players as unknown[]).filter((p): p is { number: string; name: string } => !!p && typeof (p as { number?: unknown }).number === 'string' && typeof (p as { name?: unknown }).name === 'string').slice(0, 60).map((p) => ({ number: p.number.slice(0, 4), name: p.name.slice(0, 80), ...((p as { libero?: unknown }).libero === true ? { libero: true } : {}) })) } : {}),
    source: SOURCES.includes(r.source as MatchSource) ? (r.source as MatchSource) : 'json',
    playedOn: isIsoDate(r.playedOn) ? r.playedOn : null,
    importedAt: typeof r.importedAt === 'string' ? r.importedAt : '',
    ...(typeof r.updatedAt === 'string' && r.updatedAt ? { updatedAt: r.updatedAt } : {}),
    data: checked.data,
    ...(sequence ? { sequence } : {}),
  };
}

/** Before the archive the counts were one entry per team under the setting "stats": they become one match each, with the date
 *  unknown, and the old entry is removed; what cannot be read is kept under "stats.unreadable". A failure leaves the old entry where it is. */
async function migrateEarlier(): Promise<void> {
  const old = await readSetting<unknown>('stats');
  if (old === undefined) return;
  const db = await openDatabase();
  // Entries that cannot be read stay under the old key (renamed, so the migration does not run again): nothing is lost silently.
  const skipped: Record<string, unknown> = {};
  if (typeof old === 'object' && old !== null) {
    for (const [teamId, e] of Object.entries(old as Record<string, unknown>)) {
      const entry = (typeof e === 'object' && e !== null ? e : {}) as { data?: unknown; origin?: unknown; savedAt?: unknown };
      const checked = validateRotationsData(entry.data);
      if (!checked.ok) { skipped[teamId] = e; continue; }
      const manual = entry.origin === 'manual';
      await db.put('matches', {
        id: manual ? manualId(teamId) : newMatchId(), teamId, teamName: checked.data.team.name, opponentName: null,
        source: manual ? 'manual' : 'earlier', playedOn: null, importedAt: typeof entry.savedAt === 'string' ? entry.savedAt : '', data: checked.data,
      });
    }
  }
  if (Object.keys(skipped).length > 0 || typeof old !== 'object' || old === null) await db.put('settings', Object.keys(skipped).length > 0 ? skipped : old, 'stats.unreadable');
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
  try { await (await openDatabase()).put('matches', { ...record, updatedAt: changeTime(record.updatedAt ?? record.importedAt) }); notifyLocalChange(); return true; } catch { notifyStorageError(); return false; }
}
export async function deleteMatch(id: string): Promise<boolean> {
  try { await (await openDatabase()).delete('matches', id); await noteDeletion('match', id); return true; } catch { notifyStorageError(); return false; }
}

/** The archived match that looks like this one (same day, name and counts), if any. */
export async function findSameMatch(record: MatchRecord): Promise<MatchRecord | undefined> {
  return (await listMatches()).find((m) => m.id !== record.id && isSameMatch(m, record));
}

/** The fields one reading of a match can add to another: kept from the other reading when the chosen one lacks them. */
export function filledFrom(base: MatchRecord, other: MatchRecord): MatchRecord {
  const out: MatchRecord = { ...base };
  if (out.sequence === undefined && other.sequence !== undefined) out.sequence = other.sequence;
  if ((out.players?.length ?? 0) === 0 && (other.players?.length ?? 0) > 0) out.players = other.players;
  if (out.roleFacts === undefined && other.roleFacts !== undefined) out.roleFacts = other.roleFacts;
  if (!out.championship && other.championship) out.championship = other.championship;
  if (!out.opponentName && other.opponentName) out.opponentName = other.opponentName;
  if (!out.playedOn && other.playedOn) out.playedOn = other.playedOn;
  return out;
}

/** Puts a match in the archive. When it is already there (same match), `onDuplicate` decides: 'replace' puts it in the place of the
 *  other, 'ask' returns 'duplicate', 'skip' keeps the better source (dvw and Tiebreak, then .zrv, then the scoresheet PDF; on equal
 *  sources the new reading only when it brings a different sequence) and fills it with what the other reading adds. */
export async function addMatch(record: MatchRecord, onDuplicate: 'replace' | 'skip' | 'ask' = 'ask'): Promise<'saved' | 'replaced' | 'duplicate' | 'skipped' | 'failed'> {
  const same = await findSameMatch(record);
  if (same && onDuplicate === 'ask') return 'duplicate';
  if (!same) return (await saveMatch(record)) ? 'saved' : 'failed';
  if (onDuplicate === 'replace') {
    await deleteMatch(same.id);
    return (await saveMatch(record)) ? 'replaced' : 'failed';
  }
  const newSequence = record.sequence !== undefined && JSON.stringify(same.sequence ?? null) !== JSON.stringify(record.sequence);
  const keepNew = SOURCE_RANK[record.source] < SOURCE_RANK[same.source] || (SOURCE_RANK[record.source] === SOURCE_RANK[same.source] && newSequence);
  if (keepNew) {
    await deleteMatch(same.id);
    return (await saveMatch(filledFrom(record, same))) ? 'replaced' : 'failed';
  }
  const enriched = filledFrom(same, record);
  if (JSON.stringify(enriched) === JSON.stringify(same)) return 'skipped';
  return (await saveMatch(enriched)) ? 'replaced' : 'failed';
}

export type Aliases = Record<string, string>;
export async function loadAliases(): Promise<Aliases> {
  const raw = await readSetting<unknown>(ALIASES_KEY);
  const out: Aliases = {};
  if (typeof raw === 'object' && raw !== null) for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (k && typeof v === 'string' && v) out[k] = v;
  return out;
}
export const saveAliases = (aliases: Aliases): Promise<boolean> => writeSetting(ALIASES_KEY, aliases);
/** The team a name of a file is matched to, or null. With `existing`, an alias to a team that is no longer there counts as no match. */
export const teamOfName = (aliases: Aliases, name: string, existing?: ReadonlySet<string>): string | null => {
  const id = aliases[normName(name)] ?? null;
  return id && existing && !existing.has(id) ? null : id;
};

/** What deleting a team leaves: its imported matches wait again for a team (out of every analysis, not lost), its typed counts and
 *  the names matched to it go. Returns how many imported matches went back to waiting. */
export async function releaseTeam(teamId: string): Promise<number> {
  const aliases = await loadAliases();
  let changed = false;
  for (const [k, v] of Object.entries(aliases)) if (v === teamId) { delete aliases[k]; changed = true; }
  if (changed) await saveAliases(aliases);
  let waiting = 0;
  for (const m of await listMatches()) {
    if (m.teamId !== teamId) continue;
    if (m.source === 'manual') await deleteMatch(m.id);
    else if (await saveMatch({ ...m, teamId: null })) waiting += 1;
  }
  return waiting;
}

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
const num = (v: unknown): v is string => typeof v === 'string' && /^\d{1,3}$/.test(v);
/** The role facts as stored, or null when missing or malformed. */
function roleFactsOf(v: unknown): MatchRoleFacts | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as { lineups?: unknown; liberoFor?: unknown };
  const lineups = (Array.isArray(o.lineups) ? o.lineups : []).filter((l): l is { six: string[]; setter: unknown } => !!l && Array.isArray((l as { six?: unknown }).six) && (l as { six: unknown[] }).six.length === 6 && (l as { six: unknown[] }).six.every(num)).slice(0, 10)
    .map((l) => ({ six: [...l.six], setter: num(l.setter) ? l.setter : null }));
  const liberoFor = (Array.isArray(o.liberoFor) ? o.liberoFor : []).filter(num).slice(0, 200);
  const declared: Record<string, Exclude<Role, 'libero'>> = {};
  const rawDeclared = (o as { declared?: unknown }).declared;
  if (rawDeclared && typeof rawDeclared === 'object') {
    for (const [k, r] of Object.entries(rawDeclared as Record<string, unknown>).slice(0, 60)) if (num(k) && typeof r === 'string' && (ROTATING_ROLES as readonly string[]).includes(r)) declared[k] = r as Exclude<Role, 'libero'>;
  }
  const hasDeclared = Object.keys(declared).length > 0;
  return lineups.length > 0 || liberoFor.length > 0 || hasDeclared ? { lineups, liberoFor, ...(hasDeclared ? { declared } : {}) } : null;
}

export function makeRecord(teamId: string | null, data: MatchupRotationsData, source: MatchSource, extra: { playedOn?: string | null; opponentName?: string | null; sequence?: MatchSequence | null; championship?: string | null; players?: ReadonlyArray<{ number: string; name: string; libero?: boolean }>; roleFacts?: MatchRoleFacts } = {}): MatchRecord {
  return {
    id: source === 'manual' && teamId ? manualId(teamId) : newMatchId(), teamId, teamName: data.team.name, opponentName: extra.opponentName ?? null,
    source, playedOn: extra.playedOn !== undefined ? extra.playedOn : playedOnOf(data), importedAt: new Date().toISOString(), data,
    ...(extra.sequence ? { sequence: extra.sequence } : {}),
    ...(extra.championship && extra.championship.trim() ? { championship: extra.championship.trim() } : {}),
    ...(extra.roleFacts && (extra.roleFacts.lineups.length > 0 || extra.roleFacts.liberoFor.length > 0) ? { roleFacts: extra.roleFacts } : {}),
    ...(extra.players && extra.players.length > 0 ? { players: extra.players.map((p) => ({ number: p.number, name: p.name, ...(p.libero ? { libero: true } : {}) })) } : {}),
  };
}
