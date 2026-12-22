// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later

import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { sample } from '../core/stats/test-data';
import { newTeam } from '../core/team/team';
import { closeDatabase, DB_NAME, readSetting, writeSetting } from '../storage/db';
import { deleteMatch, listMatches, makeRecord, saveMatch } from '../storage/matches';
import { deleteTeam, listTeams, saveTeam } from '../storage/roster';
import type { CloudAuth } from './auth';
import { synchronise } from './engine';
import { readSyncFile, SyncFileError, writeSyncFile } from './file';
import { localData, type LocalData } from './local';
import { EMPTY_SNAPSHOT, mergeSnapshots, type Snapshot, snapshotChanges } from './merge';
import type { RemoteFile, RemoteStorage } from './storage';

afterEach(async () => { await closeDatabase(); indexedDB.deleteDatabase(DB_NAME); });

const team = (id: string, name: string, at: string) => ({ ...newTeam(name), id, updatedAt: at });
const snap = (x: Partial<Snapshot>): Snapshot => ({ ...EMPTY_SNAPSHOT, ...x });
let n = 0;
const newId = () => `copy${++n}`;

describe('merge', () => {
  it('a change on one side wins, a deletion reaches the other side', () => {
    const base = { 'team:a': '2026-01-01T00:00:00.000Z', 'team:b': '2026-01-01T00:00:00.000Z' };
    const local = snap({ teams: [team('a', 'A2', '2026-02-01T00:00:00.000Z'), team('b', 'B', '2026-01-01T00:00:00.000Z')] });
    const remote = snap({ teams: [team('a', 'A', '2026-01-01T00:00:00.000Z')], deletions: [{ kind: 'team', id: 'b', deletedAt: '2026-02-02T00:00:00.000Z' }] });
    const { merged } = mergeSnapshots(local, remote, base, newId);
    expect(merged.teams.map((t) => t.name)).toEqual(['A2']);
    expect(merged.deletions.map((d) => d.id)).toEqual(['b']);
  });
  it('the same match changed on two devices keeps both versions', () => {
    const m = makeRecord('t', sample('A', 0.6, 0.4, 10), 'dvw', { playedOn: '2026-01-10' });
    const base = { [`match:${m.id}`]: '2026-01-01T00:00:00.000Z' };
    const local = snap({ matches: [{ ...m, teamId: 't1', updatedAt: '2026-02-01T00:00:00.000Z' }] });
    const remote = snap({ matches: [{ ...m, teamId: 't2', updatedAt: '2026-02-02T00:00:00.000Z' }] });
    const { merged, conflicts } = mergeSnapshots(local, remote, base, newId);
    expect(conflicts).toBe(1);
    expect(merged.matches.map((x) => x.teamId).sort()).toEqual(['t1', 't2']);
  });
  it('settings follow their own times', () => {
    const local = snap({ settings: [{ key: 'tactics', value: { a: 1 }, updatedAt: '2026-02-01T00:00:00.000Z' }] });
    const remote = snap({ settings: [{ key: 'tactics', value: { a: 2 }, updatedAt: '2026-03-01T00:00:00.000Z' }] });
    const { merged } = mergeSnapshots(local, remote, {}, newId);
    expect(merged.settings[0]!.value).toEqual({ a: 2 });
    expect(snapshotChanges(local, merged).puts).toHaveLength(1);
  });
});

describe('the file on the cloud', () => {
  it('is a backup that keeps settings times and deletions, and refuses other files', async () => {
    const s = snap({ teams: [team('a', 'A', '2026-01-01T00:00:00.000Z')], settings: [{ key: 'tactics', value: { x: 1 }, updatedAt: '2026-01-02T00:00:00.000Z' }], deletions: [{ kind: 'match', id: 'm1', deletedAt: '2026-01-03T00:00:00.000Z' }] });
    const back = await readSyncFile(await writeSyncFile(s, 'MatchUp test'));
    expect(back.teams[0]!.name).toBe('A');
    expect(back.settings).toEqual(s.settings);
    expect(back.deletions).toEqual(s.deletions);
    await expect(readSyncFile(new TextEncoder().encode('{"format":"x"}'))).rejects.toThrow(SyncFileError);
  });
});

/** A cloud service in memory, with versions as Drive, Dropbox and OneDrive have them. */
function memoryCloud(): RemoteStorage & { bytes: Uint8Array | null } {
  let version = 0;
  const cloud = {
    bytes: null as Uint8Array | null,
    async findArchive(): Promise<RemoteFile | null> { return cloud.bytes ? { id: 'f', version: String(version) } : null; },
    async version() { return cloud.bytes ? String(version) : null; },
    async download() { return cloud.bytes!; },
    async create(bytes: Uint8Array) { cloud.bytes = bytes; version++; return { id: 'f', version: String(version) }; },
    async update(_id: string, bytes: Uint8Array, expected: string) { if (expected !== String(version)) return null; cloud.bytes = bytes; version++; return { id: 'f', version: String(version) }; },
    async trash() { cloud.bytes = null; },
  };
  return cloud;
}

const auth: CloudAuth = { token: async () => 'token', invalidate: () => undefined, signOut: async () => undefined };

/** Another device: its data in memory. */
function memoryDevice(start: Snapshot = EMPTY_SNAPSHOT): LocalData & { data: Snapshot } {
  const meta = new Map<string, unknown>();
  const device = {
    data: start,
    async snapshot() { return device.data; },
    async applySync(puts: Parameters<LocalData['applySync']>[0], deletions: Parameters<LocalData['applySync']>[1]) {
      const replace = <T extends { id?: string; key?: string }>(list: readonly T[], kind: string): T[] => {
        const ids = new Set([...puts.filter((p) => p.kind === kind).map((p) => p.id), ...deletions.filter((d) => d.kind === kind).map((d) => d.id)]);
        return [...list.filter((x) => !ids.has((x.id ?? x.key)!)), ...puts.filter((p) => p.kind === kind).map((p) => p.record as unknown as T)];
      };
      device.data = {
        teams: replace(device.data.teams, 'team'), lineups: replace(device.data.lineups, 'lineup'), schemes: replace(device.data.schemes, 'scheme'),
        matches: replace(device.data.matches, 'match'), settings: replace(device.data.settings, 'setting'),
        deletions: [...device.data.deletions.filter((d) => !deletions.some((x) => x.kind === d.kind && x.id === d.id)), ...deletions],
      };
      return puts.length + deletions.length;
    },
    async getMeta<T>(key: string) { return meta.get(key) as T | undefined; },
    async setMeta(key: string, value: unknown) { meta.set(key, value); },
    onChange: () => () => undefined,
  };
  return device;
}

describe('two devices and one cloud', () => {
  it('this device and another one end with the same teams, matches and settings; a deletion travels', async () => {
    const cloud = memoryCloud();
    const deps = (archive: LocalData) => ({ archive, auth, appVersion: 'test', storage: () => cloud });
    // this device: the real stores
    await saveTeam(team('a', 'Trento', ''));
    await saveMatch(makeRecord('a', sample('Trento', 0.6, 0.4, 10), 'dvw', { playedOn: '2026-01-10' }));
    await writeSetting('tactics', { intents: [] });
    expect((await synchronise(deps(localData))).uploaded).toBe(true);
    // the other device receives everything and adds a team
    const other = memoryDevice();
    await synchronise(deps(other));
    expect(other.data.teams.map((t) => t.name)).toEqual(['Trento']);
    expect(other.data.matches).toHaveLength(1);
    expect(other.data.settings.map((s) => s.key)).toEqual(['tactics']);
    other.data = { ...other.data, teams: [...other.data.teams, team('b', 'Bologna', '2026-12-01T00:00:00.000Z')] };
    await synchronise(deps(other));
    // back here: the new team arrives; a match deleted here leaves the other device too
    expect((await synchronise(deps(localData))).received).toBe(1);
    expect((await listTeams()).map((t) => t.name)).toEqual(['Bologna', 'Trento']);
    await deleteMatch((await listMatches())[0]!.id);
    await synchronise(deps(localData));
    await synchronise(deps(other));
    expect(other.data.matches).toHaveLength(0);
    // a team deleted on the other device goes away here
    other.data = { ...other.data, teams: other.data.teams.filter((t) => t.id !== 'b'), deletions: [...other.data.deletions, { kind: 'team', id: 'b', deletedAt: new Date(Date.now() + 1000).toISOString() }] };
    await synchronise(deps(other));
    await synchronise(deps(localData));
    expect((await listTeams()).map((t) => t.name)).toEqual(['Trento']);
  });

  it('a change made here during a round is not overwritten', async () => {
    await saveTeam(team('a', 'Mine', ''));
    const before = await localData.snapshot();
    const seen = new Map(before.teams.map((t) => [`team:${t.id}`, t.updatedAt]));
    await saveTeam({ ...(await listTeams())[0]!, name: 'Mine, changed' });
    const remote = { kind: 'team' as const, id: 'a', record: team('a', 'From the cloud', '2027-01-01T00:00:00.000Z'), stamp: '2027-01-01T00:00:00.000Z' };
    expect(await localData.applySync([remote], [], seen)).toBe(0);
    expect((await listTeams())[0]!.name).toBe('Mine, changed');
  });

  it('local deletions and setting times are noted for the synchronisation, never put in a backup', async () => {
    await saveTeam(team('a', 'A', ''));
    await deleteTeam('a');
    await writeSetting('tactics', { x: 1 });
    const s = await localData.snapshot();
    expect(s.deletions.map((d) => `${d.kind}:${d.id}`)).toContain('team:a');
    expect(s.settings[0]!.updatedAt).not.toBe('');
    expect(await readSetting('settings')).toBeUndefined();
    const { exportBackup } = await import('../storage/backup');
    expect((await exportBackup('t')).settings.map(([k]) => k)).toEqual(['tactics']);
  });
});
