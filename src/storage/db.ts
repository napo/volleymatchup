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

/** Fired on window after a change made on this device to data that the cloud synchronisation carries. */
export const LOCAL_CHANGE_EVENT = 'matchup:local-change';
/** Fired on window after the synchronisation wrote changes received from another device. */
export const REMOTE_CHANGE_EVENT = 'matchup:remote-change';

export function notifyLocalChange(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(LOCAL_CHANGE_EVENT));
}

/**
 * Settings that belong to the data and travel with the synchronisation: names matched to teams, remembered setters, tactical
 * requests, the coach's profiles, history and active profile, the period of the statistics. The interface settings, the teams
 * open on the court and the state of the synchronisation belong to the device and stay here.
 */
export const SYNCED_SETTINGS: readonly string[] = ['teamAliases', 'knownSetters', 'tactics', 'coach.profiles', 'coach.history', 'coach.active', 'statsPeriod', 'today.match', 'weights'];
/** Time of the last change of each synced setting (key -> ISO time). */
export const SETTING_STAMPS = 'sync.settingStamps';
/** Records deleted on this device, so that the deletion reaches the other devices: [{ kind, id, deletedAt }]. */
export const DELETIONS = 'sync.deletions';
export type SyncKind = 'team' | 'lineup' | 'scheme' | 'match' | 'setting';

/** A time after `previous` (ISO), even when the clock went back or two changes fall in the same millisecond. */
export function changeTime(previous?: string | null, now = new Date()): string {
  const t = now.toISOString();
  if (!previous || t > previous) return t;
  return new Date(Date.parse(previous) + 1).toISOString();
}

/** Notes a deletion made on this device (the synchronisation carries it); deletions older than 400 days are forgotten. */
export async function noteDeletion(kind: SyncKind, id: string): Promise<void> {
  try {
    const db = await openDatabase();
    const now = new Date();
    const oldest = new Date(now.getTime() - 400 * 86_400_000).toISOString();
    const list = (((await db.get('settings', DELETIONS)) ?? []) as Array<{ kind: SyncKind; id: string; deletedAt: string }>)
      .filter((d) => d.deletedAt >= oldest && !(d.kind === kind && d.id === id));
    await db.put('settings', [...list, { kind, id, deletedAt: now.toISOString() }], DELETIONS);
    notifyLocalChange();
  } catch {
    // the deletion stays local: at worst the record comes back from another device
  }
}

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
    const db = await openDatabase();
    await db.put('settings', value, key);
    if (SYNCED_SETTINGS.includes(key)) {
      const stamps = ((await db.get('settings', SETTING_STAMPS)) ?? {}) as Record<string, string>;
      await db.put('settings', { ...stamps, [key]: changeTime(stamps[key]) }, SETTING_STAMPS);
      notifyLocalChange();
    }
    return true;
  } catch {
    notifyStorageError();
    return false;
  }
}
