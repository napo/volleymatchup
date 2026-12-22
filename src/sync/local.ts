// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The data of this device as the synchronisation sees it: a snapshot of the stores (with the synced settings, their times and
// the deletions), the changes received written in one transaction, the state of the synchronisation (device only), and the
// local changes that ask for a new round. A record changed here while a round was running keeps the local change: the next
// round carries it.

import { DELETIONS, LOCAL_CHANGE_EVENT, REMOTE_CHANGE_EVENT, SETTING_STAMPS, SYNCED_SETTINGS, openDatabase } from '../storage/db';
import { sanitizeMatch } from '../storage/matches';
import { sanitizeLineup, sanitizeScheme, sanitizeTeam } from '../storage/roster';
import type { Deletion, Entry, SettingRecord, Snapshot, SyncKind } from './merge';
import { stampOf, syncKey } from './merge';

const STORE: Record<Exclude<SyncKind, 'setting'>, 'teams' | 'lineups' | 'schemes' | 'matches'> = { team: 'teams', lineup: 'lineups', scheme: 'schemes', match: 'matches' };
const META = 'sync.meta.';

export interface LocalData {
  snapshot(): Promise<Snapshot>;
  /** Writes the changes received; `seen` is the time of every record when the snapshot was read. Returns how many were written. */
  applySync(puts: readonly Entry[], deletions: readonly Deletion[], seen: ReadonlyMap<string, string>): Promise<number>;
  getMeta<T>(key: string): Promise<T | undefined>;
  setMeta(key: string, value: unknown): Promise<void>;
  /** Calls back after every local change of synced data; returns the function that stops listening. */
  onChange(listener: () => void): () => void;
}

const keep = <T>(list: unknown[], check: (x: unknown) => T | null): T[] => list.map(check).filter((x): x is T => x !== null);

export const localData: LocalData = {
  async snapshot() {
    const db = await openDatabase();
    const tx = db.transaction(['teams', 'lineups', 'schemes', 'matches', 'settings'], 'readonly');
    const [teams, lineups, schemes, matches] = await Promise.all([tx.objectStore('teams').getAll(), tx.objectStore('lineups').getAll(), tx.objectStore('schemes').getAll(), tx.objectStore('matches').getAll()]);
    const settingsStore = tx.objectStore('settings');
    const stamps = ((await settingsStore.get(SETTING_STAMPS)) ?? {}) as Record<string, string>;
    const settings: SettingRecord[] = [];
    for (const key of SYNCED_SETTINGS) {
      const value = await settingsStore.get(key);
      if (value !== undefined) settings.push({ key, value, updatedAt: stamps[key] ?? '' });
    }
    const deletions = ((await settingsStore.get(DELETIONS)) ?? []) as Deletion[];
    await tx.done;
    return { teams: keep(teams, sanitizeTeam), lineups: keep(lineups, sanitizeLineup), schemes: keep(schemes, sanitizeScheme), matches: keep(matches, sanitizeMatch), settings, deletions };
  },

  async applySync(puts, deletions, seen) {
    const db = await openDatabase();
    const tx = db.transaction(['teams', 'lineups', 'schemes', 'matches', 'settings'], 'readwrite');
    const settingsStore = tx.objectStore('settings');
    const stamps = { ...(((await settingsStore.get(SETTING_STAMPS)) ?? {}) as Record<string, string>) };
    const log = [...(((await settingsStore.get(DELETIONS)) ?? []) as Deletion[])];
    // The time a record has now on this device: different from `seen` when it changed during the round.
    const current = async (kind: SyncKind, id: string): Promise<string | undefined> => {
      if (kind === 'setting') return (await settingsStore.get(id)) === undefined ? log.find((d) => d.kind === kind && d.id === id)?.deletedAt : (stamps[id] ?? '');
      const r = await tx.objectStore(STORE[kind]).get(id);
      return r ? stampOf(kind, r) : log.find((d) => d.kind === kind && d.id === id)?.deletedAt;
    };
    let written = 0;
    for (const e of puts) {
      if ((await current(e.kind, e.id)) !== seen.get(syncKey(e.kind, e.id))) continue;
      if (e.kind === 'setting') {
        const s = e.record as SettingRecord;
        await settingsStore.put(s.value, s.key);
        stamps[s.key] = s.updatedAt;
      } else {
        await tx.objectStore(STORE[e.kind]).put(e.record as never);
      }
      written++;
    }
    for (const d of deletions) {
      if ((await current(d.kind, d.id)) !== seen.get(syncKey(d.kind, d.id))) continue;
      if (d.kind === 'setting') { await settingsStore.delete(d.id); delete stamps[d.id]; } else await tx.objectStore(STORE[d.kind]).delete(d.id);
      const i = log.findIndex((x) => x.kind === d.kind && x.id === d.id);
      if (i >= 0) log.splice(i, 1);
      log.push(d);
      written++;
    }
    await settingsStore.put(stamps, SETTING_STAMPS);
    await settingsStore.put(log, DELETIONS);
    await tx.done;
    if (written > 0 && typeof window !== 'undefined') window.dispatchEvent(new Event(REMOTE_CHANGE_EVENT));
    return written;
  },

  async getMeta<T>(key: string) {
    try { return (await (await openDatabase()).get('settings', META + key)) as T | undefined; } catch { return undefined; }
  },
  async setMeta(key, value) {
    const db = await openDatabase();
    if (value === null || value === undefined) await db.delete('settings', META + key);
    else await db.put('settings', value, META + key);
  },
  onChange(listener) {
    if (typeof window === 'undefined') return () => undefined;
    window.addEventListener(LOCAL_CHANGE_EVENT, listener);
    return () => window.removeEventListener(LOCAL_CHANGE_EVENT, listener);
  },
};
