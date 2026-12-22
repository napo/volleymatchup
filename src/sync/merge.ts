// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Merging the data of this device with the copy on the user's cloud service. Adapted from VolleyReport (src/sync/merge.ts,
// https://github.com/napo/volleyreportxls, same author and licence) to the records of MatchUp.
//
// Every record (team, lineup, scheme, match, synced setting) carries the time of its last change; a deleted record leaves a
// deletion with its time, so that the deletion reaches the other devices instead of the record coming back. The base is the
// time of every record at the last synchronisation: a side whose time differs from the base has changed since.
// - Changed on one side only: that side wins.
// - Changed on both sides: the latest change wins. Two different versions of the same match are both kept: the older one
//   becomes a copy with a new id, so no imported counts are lost.
// - The same time on both sides is the same version, whatever the content.
// - A time in the file earlier than the base is an older copy written over a newer one: it is not a change.

import type { CustomScheme } from '../core/schemes/schemes';
import type { MatchRecord } from '../core/stats/archive';
import type { Lineup, Team } from '../core/team/team';

export type SyncKind = 'team' | 'lineup' | 'scheme' | 'match' | 'setting';

export interface Deletion {
  readonly kind: SyncKind;
  readonly id: string;
  readonly deletedAt: string;
}

/** A synced setting with the time of its last change. */
export interface SettingRecord {
  readonly key: string;
  readonly value: unknown;
  readonly updatedAt: string;
}

export interface Snapshot {
  readonly teams: readonly Team[];
  readonly lineups: readonly Lineup[];
  readonly schemes: readonly CustomScheme[];
  readonly matches: readonly MatchRecord[];
  readonly settings: readonly SettingRecord[];
  readonly deletions: readonly Deletion[];
}

/** Time of every record (key "kind:id") at the last synchronisation. */
export type SyncBase = Readonly<Record<string, string>>;

export const EMPTY_SNAPSHOT: Snapshot = { teams: [], lineups: [], schemes: [], matches: [], settings: [], deletions: [] };

/** Deletions older than this are forgotten: a device offline for longer may bring the record back. */
const DELETION_KEPT_DAYS = 400;

type AnyRecord = Team | Lineup | CustomScheme | MatchRecord | SettingRecord;
export interface Entry { readonly kind: SyncKind; readonly id: string; readonly record: AnyRecord | null; readonly stamp: string }

export const syncKey = (kind: SyncKind, id: string): string => `${kind}:${id}`;

/** The time of the last change of a record. */
export function stampOf(kind: SyncKind, r: AnyRecord): string {
  if (kind === 'match') { const m = r as MatchRecord; return m.updatedAt ?? m.importedAt ?? ''; }
  return (r as { updatedAt?: string }).updatedAt ?? '';
}
const idOf = (kind: SyncKind, r: AnyRecord): string => (kind === 'setting' ? (r as SettingRecord).key : (r as { id: string }).id);

function entries(s: Snapshot): Map<string, Entry> {
  const map = new Map<string, Entry>();
  const add = (kind: SyncKind, records: readonly AnyRecord[]): void => {
    for (const record of records) map.set(syncKey(kind, idOf(kind, record)), { kind, id: idOf(kind, record), record, stamp: stampOf(kind, record) });
  };
  add('team', s.teams);
  add('lineup', s.lineups);
  add('scheme', s.schemes);
  add('match', s.matches);
  add('setting', s.settings);
  // A deletion hides a record of the same snapshot only when it is later.
  for (const d of s.deletions) {
    const key = syncKey(d.kind, d.id);
    const present = map.get(key);
    if (!present || present.stamp < d.deletedAt) map.set(key, { kind: d.kind, id: d.id, record: null, stamp: d.deletedAt });
  }
  return map;
}

const content = (e: Entry): string => JSON.stringify(e.record);
/** A match by what it holds: everything but its id and its times. */
const matchContent = (m: MatchRecord): string => { const { id: _i, updatedAt: _u, importedAt: _t, ...rest } = m; return JSON.stringify(rest); };
const same = (a: Entry, b: Entry): boolean => (a.record === null) === (b.record === null) && (a.record === null || content(a) === content(b));

/** The latest of two entries; on the same time a deletion wins, then the local one. */
const latest = (local: Entry, remote: Entry): Entry =>
  remote.stamp > local.stamp || (remote.stamp === local.stamp && remote.record === null && local.record !== null) ? remote : local;

export interface MergeResult {
  readonly merged: Snapshot;
  readonly base: SyncBase;
  /** Matches changed on both sides with different data: the older version kept as a copy. */
  readonly conflicts: number;
}

export function mergeSnapshots(local: Snapshot, remote: Snapshot, base: SyncBase, newId: () => string, now = new Date()): MergeResult {
  const l = entries(local);
  const r = entries(remote);
  const out = new Map<string, Entry>();
  let conflicts = 0;
  for (const key of new Set([...l.keys(), ...r.keys()])) {
    const a = l.get(key);
    const b = r.get(key);
    if (!a || !b) { out.set(key, (a ?? b)!); continue; }
    if (same(a, b) || (a.record && b.record && a.stamp === b.stamp)) { out.set(key, a); continue; }
    const localChanged = a.stamp !== base[key];
    const stale = base[key] !== undefined && b.stamp < base[key]!;
    const remoteChanged = b.stamp !== base[key] && !stale;
    if (!remoteChanged || localChanged !== remoteChanged) { out.set(key, remoteChanged ? b : a); continue; }
    const winner = latest(a, b);
    out.set(key, winner);
    const loser = winner === a ? b : a;
    if (winner.kind === 'match' && winner.record && loser.record && matchContent(winner.record as MatchRecord) !== matchContent(loser.record as MatchRecord)) {
      const id = newId();
      out.set(syncKey('match', id), { kind: 'match', id, record: { ...(loser.record as MatchRecord), id }, stamp: loser.stamp });
      conflicts++;
    }
  }
  const oldest = new Date(now.getTime() - DELETION_KEPT_DAYS * 86_400_000).toISOString();
  const kept = [...out.values()].filter((e) => e.record !== null || e.stamp >= oldest);
  const records = <T>(kind: SyncKind): T[] => kept.filter((e) => e.kind === kind && e.record).map((e) => e.record as T);
  const merged: Snapshot = {
    teams: records<Team>('team'), lineups: records<Lineup>('lineup'), schemes: records<CustomScheme>('scheme'),
    matches: records<MatchRecord>('match'), settings: records<SettingRecord>('setting'),
    deletions: kept.filter((e) => e.record === null).map((e) => ({ kind: e.kind, id: e.id, deletedAt: e.stamp })),
  };
  return { merged, base: Object.fromEntries(kept.map((e) => [syncKey(e.kind, e.id), e.stamp])), conflicts };
}

/** Records to write and to delete to turn `from` into `to`, by key. */
export function snapshotChanges(from: Snapshot, to: Snapshot): { puts: Entry[]; deletions: Deletion[]; changed: boolean } {
  const before = entries(from);
  const after = entries(to);
  const puts: Entry[] = [];
  const deletions: Deletion[] = [];
  for (const [key, entry] of after) {
    const old = before.get(key);
    if (old && same(old, entry) && old.stamp === entry.stamp) continue;
    if (entry.record) puts.push(entry);
    else if (old?.record) deletions.push({ kind: entry.kind, id: entry.id, deletedAt: entry.stamp });
    else if (!old) deletions.push({ kind: entry.kind, id: entry.id, deletedAt: entry.stamp });
  }
  return { puts, deletions, changed: puts.length > 0 || deletions.length > 0 };
}

/** Time of every record and deletion of a snapshot, by key: what the local data held when it was read. */
export const snapshotStamps = (s: Snapshot): ReadonlyMap<string, string> => new Map([...entries(s)].map(([key, e]) => [key, e.stamp]));
