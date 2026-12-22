// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The full backup: one JSON file with everything MatchUp keeps on the device (teams, lineups, custom schemes, the archive of
// matches, and the settings store, which also holds the names matched to teams, the remembered setters, the tactical requests,
// the coach's history and preferences and the interface settings). Format "matchup-backup", version 1 (database v3).
// Reading a backup validates every record: the ones that cannot be used are dropped and counted, never guessed. A newer
// version of the format is refused with a clear reason. Applying it either replaces everything or merges.

import { openDatabase } from './db';
import { sanitizeMatch } from './matches';
import { sanitizeLineup, sanitizeScheme, sanitizeTeam } from './roster';
import type { MatchRecord } from '../core/stats/archive';
import type { CustomScheme } from '../core/schemes/schemes';
import type { Lineup, Team } from '../core/team/team';

export const BACKUP_FORMAT = 'matchup-backup';
export const BACKUP_VERSION = 1;
const ALIASES_KEY = 'teamAliases';

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: number;
  app: string;
  exportedAt: string;
  teams: Team[];
  lineups: Lineup[];
  schemes: CustomScheme[];
  matches: MatchRecord[];
  /** The settings store as [key, value] pairs. */
  settings: Array<[string, unknown]>;
}

export interface BackupCounts { teams: number; lineups: number; schemes: number; matches: number; settings: number }
export type BackupReading =
  | { ok: true; backup: Backup; counts: BackupCounts; dropped: BackupCounts }
  | { ok: false; reason: 'notJson' | 'notBackup' | 'newer' };

export type ApplyMode = 'replace' | 'merge';

const STORES = ['teams', 'lineups', 'schemes', 'matches'] as const;

/** Everything on the device, as a backup. */
export async function exportBackup(app: string): Promise<Backup> {
  const db = await openDatabase();
  const keys = await db.getAllKeys('settings');
  const settings: Array<[string, unknown]> = [];
  // the state of the synchronisation belongs to this device (its file, its base, its deletions): never copied
  for (const k of keys) if (!String(k).startsWith('sync.')) settings.push([String(k), await db.get('settings', k)]);
  return {
    format: BACKUP_FORMAT, version: BACKUP_VERSION, app, exportedAt: new Date().toISOString(),
    teams: await db.getAll('teams'), lineups: await db.getAll('lineups'), schemes: await db.getAll('schemes'), matches: await db.getAll('matches'),
    settings,
  };
}

export const backupFileName = (date = new Date()): string => `matchup-backup-${date.toISOString().slice(0, 10)}.json`;

const countsOf = (b: Pick<Backup, 'teams' | 'lineups' | 'schemes' | 'matches' | 'settings'>): BackupCounts =>
  ({ teams: b.teams.length, lineups: b.lineups.length, schemes: b.schemes.length, matches: b.matches.length, settings: b.settings.length });

/** Reads and validates the text of a backup file. */
export function readBackup(text: string): BackupReading {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { ok: false, reason: 'notJson' }; }
  if (typeof raw !== 'object' || raw === null || (raw as { format?: unknown }).format !== BACKUP_FORMAT) return { ok: false, reason: 'notBackup' };
  const r = raw as Record<string, unknown>;
  const version = Number(r.version);
  if (!Number.isInteger(version) || version < 1) return { ok: false, reason: 'notBackup' };
  if (version > BACKUP_VERSION) return { ok: false, reason: 'newer' };
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  const keep = <T>(items: unknown[], check: (x: unknown) => T | null): T[] => items.map(check).filter((x): x is T => x !== null);
  const rawSettings = list(r.settings);
  const settings = rawSettings.filter((e): e is [string, unknown] => Array.isArray(e) && e.length === 2 && typeof e[0] === 'string' && e[0] !== '' && !e[0].startsWith('sync.'));
  const teams = keep(list(r.teams), sanitizeTeam);
  const lineups = keep(list(r.lineups), sanitizeLineup);
  const schemes = keep(list(r.schemes), sanitizeScheme);
  const matches = keep(list(r.matches), sanitizeMatch);
  const backup: Backup = { format: BACKUP_FORMAT, version, app: typeof r.app === 'string' ? r.app : '', exportedAt: typeof r.exportedAt === 'string' ? r.exportedAt : '', teams, lineups, schemes, matches, settings };
  const counts = countsOf(backup);
  const dropped: BackupCounts = {
    teams: list(r.teams).length - teams.length, lineups: list(r.lineups).length - lineups.length, schemes: list(r.schemes).length - schemes.length,
    matches: list(r.matches).length - matches.length, settings: rawSettings.length - settings.length,
  };
  return { ok: true, backup, counts, dropped };
}

/** How many records of the backup are already on the device (same id or key): replaced by a merge. */
export async function overlapOf(backup: Backup): Promise<BackupCounts> {
  const db = await openDatabase();
  const has = async (store: (typeof STORES)[number], ids: string[]): Promise<number> => {
    const here = new Set((await db.getAllKeys(store)).map(String));
    return ids.filter((id) => here.has(id)).length;
  };
  const settingKeys = new Set((await db.getAllKeys('settings')).map(String));
  return {
    teams: await has('teams', backup.teams.map((x) => x.id)), lineups: await has('lineups', backup.lineups.map((x) => x.id)),
    schemes: await has('schemes', backup.schemes.map((x) => x.id)), matches: await has('matches', backup.matches.map((x) => x.id)),
    settings: backup.settings.filter(([k]) => settingKeys.has(k)).length,
  };
}

/**
 * Writes a backup on the device in one transaction (all or nothing).
 * replace: everything on the device is deleted first, then the backup is written.
 * merge: teams, lineups, schemes and matches of the backup are added; on the same id the backup wins. The settings already on the
 * device stay (interface, requests, history, preferences), the missing ones are taken from the backup, and the names matched to
 * teams are joined (on the same name the backup wins).
 */
export async function applyBackup(backup: Backup, mode: ApplyMode): Promise<boolean> {
  try {
    const db = await openDatabase();
    const tx = db.transaction(['settings', ...STORES], 'readwrite');
    if (mode === 'replace') for (const store of ['settings', ...STORES] as const) await tx.objectStore(store).clear();
    for (const x of backup.teams) await tx.objectStore('teams').put(x);
    for (const x of backup.lineups) await tx.objectStore('lineups').put(x);
    for (const x of backup.schemes) await tx.objectStore('schemes').put(x);
    for (const x of backup.matches) await tx.objectStore('matches').put(x);
    const settings = tx.objectStore('settings');
    for (const [key, value] of backup.settings) {
      if (mode === 'replace') { await settings.put(value, key); continue; }
      const current = await settings.get(key);
      if (key === ALIASES_KEY && typeof current === 'object' && current !== null && typeof value === 'object' && value !== null) await settings.put({ ...current, ...value }, key);
      else if (current === undefined) await settings.put(value, key);
    }
    await tx.done;
    return true;
  } catch {
    return false;
  }
}
