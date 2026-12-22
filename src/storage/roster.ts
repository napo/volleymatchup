// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Teams, lineups and custom schemes in IndexedDB. Deleting a team deletes its lineups. Every call
// resolves even when storage is blocked (the UI then keeps the work in memory only).

import type { CustomScheme } from '../core/schemes/schemes';
import { playingSystemOf, type Lineup, type Team } from '../core/team/team';
import { migrateRoleNote } from '../core/team/role-source';
import { DICTIONARIES } from '../i18n/messages';
import { notifyStorageError, openDatabase } from './db';

async function safe<T>(fallback: T, run: () => Promise<T>): Promise<T> {
  try { return await run(); } catch { return fallback; }
}

/** A write: like safe, but a failure is told to the interface. */
async function safeWrite(run: () => Promise<boolean>): Promise<boolean> {
  const ok = await safe(false, run);
  if (!ok) notifyStorageError();
  return ok;
}

/** The old texts of the deduced roles, in every language: the players that still carry them get the source as a field. */
const OLD_NOTES = {
  deduced: Object.values(DICTIONARIES).map((d) => d.playerRoleDeduced),
  toCheck: Object.values(DICTIONARIES).map((d) => d.playerRoleToCheck),
};
const readTeam = (t: Team): Team => ({ ...t, system: playingSystemOf(t.system), players: (Array.isArray(t.players) ? t.players : []).map((p) => migrateRoleNote(p, OLD_NOTES)) });

export const listTeams = (): Promise<Team[]> => safe([], async () => (await (await openDatabase()).getAll('teams')).map(readTeam).sort((a, b) => a.name.localeCompare(b.name)));
export const saveTeam = (team: Team): Promise<boolean> => safeWrite(async () => { await (await openDatabase()).put('teams', { ...team, updatedAt: new Date().toISOString() }); return true; });

export const listLineups = (teamId?: string): Promise<Lineup[]> => safe([], async () => {
  const db = await openDatabase();
  const all = teamId ? await db.getAllFromIndex('lineups', 'byTeam', teamId) : await db.getAll('lineups');
  return all.map((l) => ({ ...l, system: playingSystemOf(l.system) }));
});
export const saveLineup = (lineup: Lineup): Promise<boolean> => safeWrite(async () => { await (await openDatabase()).put('lineups', { ...lineup, updatedAt: new Date().toISOString() }); return true; });
export const deleteLineup = (id: string): Promise<boolean> => safeWrite(async () => { await (await openDatabase()).delete('lineups', id); return true; });

export async function deleteTeam(id: string): Promise<boolean> {
  return safeWrite(async () => {
    const db = await openDatabase();
    const tx = db.transaction(['teams', 'lineups'], 'readwrite');
    for (const key of await tx.objectStore('lineups').index('byTeam').getAllKeys(id)) await tx.objectStore('lineups').delete(key);
    await tx.objectStore('teams').delete(id);
    await tx.done;
    return true;
  });
}

export const listSchemes = (): Promise<CustomScheme[]> => safe([], async () => (await openDatabase()).getAll('schemes'));
export const saveScheme = (scheme: CustomScheme): Promise<boolean> => safeWrite(async () => { await (await openDatabase()).put('schemes', scheme); return true; });
export const deleteScheme = (id: string): Promise<boolean> => safeWrite(async () => { await (await openDatabase()).delete('schemes', id); return true; });
