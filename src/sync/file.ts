// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The file on the cloud service: a MatchUp backup in the .mtp form (gzip JSON, src/storage/mtp.ts) (src/storage/backup.ts), so that the user can also download it and open it
// by hand, with two more fields only the synchronisation reads: the time of the last change of each synced setting and the
// deletions. Reading never trusts the file: every record goes through the checks of the backup.

import { BACKUP_FORMAT, BACKUP_VERSION, readBackup } from '../storage/backup';
import { SYNCED_SETTINGS } from '../storage/db';
import { packMtp, unpackMtp } from '../storage/mtp';
import type { Deletion, Snapshot, SyncKind } from './merge';

/** Name of the file in the "MatchUp" folder (Drive) or in the app folder (Dropbox, OneDrive). */
export const SYNC_FILE_NAME = 'MatchUp.mtp';

const KINDS: readonly SyncKind[] = ['team', 'lineup', 'scheme', 'match', 'setting'];
const iso = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));

/** The file cannot be read: not a MatchUp file, or written by a newer version. */
export class SyncFileError extends Error {
  constructor(readonly reason: 'notJson' | 'notBackup' | 'newer') { super(`sync file: ${reason}`); }
}

export async function writeSyncFile(s: Snapshot, app: string, now = new Date()): Promise<Uint8Array> {
  const file = {
    format: BACKUP_FORMAT, version: BACKUP_VERSION, app, exportedAt: now.toISOString(),
    teams: s.teams, lineups: s.lineups, schemes: s.schemes, matches: s.matches,
    settings: s.settings.map((x) => [x.key, x.value]),
    settingStamps: Object.fromEntries(s.settings.map((x) => [x.key, x.updatedAt])),
    deletions: s.deletions,
  };
  return packMtp(JSON.stringify(file));
}

export async function readSyncFile(bytes: Uint8Array): Promise<Snapshot> {
  let text: string;
  try { text = await unpackMtp(bytes); } catch { throw new SyncFileError('notJson'); }
  const reading = readBackup(text);
  if (!reading.ok) throw new SyncFileError(reading.reason);
  const raw = JSON.parse(text) as { settingStamps?: unknown; deletions?: unknown };
  const stamps = raw.settingStamps && typeof raw.settingStamps === 'object' ? (raw.settingStamps as Record<string, unknown>) : {};
  const settings = reading.backup.settings
    .filter(([key]) => SYNCED_SETTINGS.includes(key))
    .map(([key, value]) => ({ key, value, updatedAt: iso(stamps[key]) ? (stamps[key] as string) : '' }));
  const deletions: Deletion[] = (Array.isArray(raw.deletions) ? raw.deletions : []).flatMap((d: unknown) => {
    const x = d as { kind?: unknown; id?: unknown; deletedAt?: unknown };
    return x && KINDS.includes(x.kind as SyncKind) && typeof x.id === 'string' && x.id && iso(x.deletedAt) ? [{ kind: x.kind as SyncKind, id: x.id, deletedAt: x.deletedAt }] : [];
  });
  const { teams, lineups, schemes, matches } = reading.backup;
  return { teams, lineups, schemes, matches, settings, deletions };
}
