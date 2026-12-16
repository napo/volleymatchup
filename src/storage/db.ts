// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Local persistence (IndexedDB through idb). v1: settings. v2: teams, lineups and custom schemes. v3: matches (the
// archive of rally counts, one record per match and team). Everything stays
// on the device.

import { openDB } from 'idb';
import type { DBSchema, IDBPDatabase } from 'idb';
import type { MatchRecord } from '../core/stats/archive';
import type { CustomScheme } from '../core/schemes/schemes';
import type { Lineup, Team } from '../core/team/team';

export const DB_NAME = 'volleymatchup';

/** Fired on window when a write to the device fails, so the interface can say so instead of losing work silently. */
export const STORAGE_ERROR_EVENT = 'matchup:storage-error';

export function notifyStorageError(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(STORAGE_ERROR_EVENT));
}
export const DB_VERSION = 3;

interface MatchUpDB extends DBSchema {
  /** Key/value settings and the wheel state. */
  settings: { key: string; value: unknown };
  teams: { key: string; value: Team };
  lineups: { key: string; value: Lineup; indexes: { byTeam: string } };
  schemes: { key: string; value: CustomScheme };
  matches: { key: string; value: MatchRecord; indexes: { byTeam: string } };
}

let dbPromise: Promise<IDBPDatabase<MatchUpDB>> | null = null;

export function openDatabase(): Promise<IDBPDatabase<MatchUpDB>> {
  dbPromise ??= openDB<MatchUpDB>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings');
      if (!db.objectStoreNames.contains('teams')) db.createObjectStore('teams', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('lineups')) db.createObjectStore('lineups', { keyPath: 'id' }).createIndex('byTeam', 'teamId');
      if (!db.objectStoreNames.contains('schemes')) db.createObjectStore('schemes', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('matches')) db.createObjectStore('matches', { keyPath: 'id' }).createIndex('byTeam', 'teamId');
    },
  });
  return dbPromise;
}

/** Used by tests to start from a clean connection. */
export async function closeDatabase(): Promise<void> {
  if (!dbPromise) return;
  (await dbPromise).close();
  dbPromise = null;
}

export async function readSetting<T>(key: string): Promise<T | undefined> {
  try {
    return (await (await openDatabase()).get('settings', key)) as T | undefined;
  } catch {
    return undefined; // storage blocked (private mode): the app works, nothing is remembered
  }
}

export async function writeSetting(key: string, value: unknown): Promise<boolean> {
  try {
    await (await openDatabase()).put('settings', value, key);
    return true;
  } catch {
    notifyStorageError();
    return false;
  }
}
