// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Teams, lineups and custom schemes in IndexedDB. Deleting a team deletes its lineups. Every call
// resolves even when storage is blocked (the UI then keeps the work in memory only).

import type { CustomScheme } from '../core/schemes/schemes';
import { playingSystemOf, type Lineup, type Team } from '../core/team/team';
import { ALL_ROLES } from '../core/roles';
import { migrateRoleNote } from '../core/team/role-source';
import { DICTIONARIES } from '../i18n/messages';
import { changeTime, noteDeletion, notifyLocalChange, notifyStorageError, openDatabase } from './db';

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

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): v is string => typeof v === 'string';

/** A team read from a store or a backup, or null when it cannot be used: an id, a name and players with id, jersey and role. */
export function sanitizeTeam(raw: unknown): Team | null {
  if (!isObj(raw) || !str(raw.id) || !raw.id || !str(raw.name)) return null;
  const players = (Array.isArray(raw.players) ? raw.players : []).filter((p): p is Team['players'][number] =>
    isObj(p) && str(p.id) && typeof p.jersey === 'number' && Number.isFinite(p.jersey) && str(p.role) && (ALL_ROLES as readonly string[]).includes(p.role))
    .map((p) => ({ ...p, label: str(p.label) ? p.label : '', notes: str(p.notes) ? p.notes : '' }));
  return readTeam({ ...(raw as unknown as Team), players, notes: str(raw.notes) ? raw.notes : '', updatedAt: str(raw.updatedAt) ? raw.updatedAt : '' });
}

/** A lineup read from a store or a backup, or null: an id, a team and the players by role. */
export function sanitizeLineup(raw: unknown): Lineup | null {
  if (!isObj(raw) || !str(raw.id) || !raw.id || !str(raw.teamId) || !isObj(raw.assignment)) return null;
  const pos = Number(raw.setterPosition);
  return { ...(raw as unknown as Lineup), name: str(raw.name) ? raw.name : '', system: playingSystemOf(raw.system), setterPosition: (pos >= 1 && pos <= 6 && Number.isInteger(pos) ? pos : 1) as Lineup['setterPosition'], notes: str(raw.notes) ? raw.notes : '', updatedAt: str(raw.updatedAt) ? raw.updatedAt : '' };
}

/** A custom scheme read from a backup, or null: an id, a name and a view. */
export function sanitizeScheme(raw: unknown): CustomScheme | null {
  if (!isObj(raw) || !str(raw.id) || !raw.id || !str(raw.name) || (raw.view !== 'reception' && raw.view !== 'defense')) return null;
  return raw as unknown as CustomScheme;
}

/** The teams on the device; a record that cannot be used is left out instead of breaking the views. */
export const listTeams = (): Promise<Team[]> => safe([], async () => (await (await openDatabase()).getAll('teams')).map(sanitizeTeam).filter((t): t is Team => t !== null).sort((a, b) => a.name.localeCompare(b.name)));
export const saveTeam = (team: Team): Promise<boolean> => safeWrite(async () => { await (await openDatabase()).put('teams', { ...team, updatedAt: changeTime(team.updatedAt) }); notifyLocalChange(); return true; });

export const listLineups = (teamId?: string): Promise<Lineup[]> => safe([], async () => {
  const db = await openDatabase();
  const all = teamId ? await db.getAllFromIndex('lineups', 'byTeam', teamId) : await db.getAll('lineups');
  return all.map(sanitizeLineup).filter((l): l is Lineup => l !== null);
});
export const saveLineup = (lineup: Lineup): Promise<boolean> => safeWrite(async () => { await (await openDatabase()).put('lineups', { ...lineup, updatedAt: changeTime(lineup.updatedAt) }); notifyLocalChange(); return true; });
export const deleteLineup = (id: string): Promise<boolean> => safeWrite(async () => { await (await openDatabase()).delete('lineups', id); await noteDeletion('lineup', id); return true; });

export async function deleteTeam(id: string): Promise<boolean> {
  return safeWrite(async () => {
    const db = await openDatabase();
    const tx = db.transaction(['teams', 'lineups'], 'readwrite');
    const lineups = await tx.objectStore('lineups').index('byTeam').getAllKeys(id);
    for (const key of lineups) await tx.objectStore('lineups').delete(key);
    await tx.objectStore('teams').delete(id);
    await tx.done;
    for (const key of lineups) await noteDeletion('lineup', String(key));
    await noteDeletion('team', id);
    return true;
  });
}

export const listSchemes = (): Promise<CustomScheme[]> => safe([], async () => ((await (await openDatabase()).getAll('schemes')) as unknown[]).map(sanitizeScheme).filter((x): x is CustomScheme => x !== null));
export const saveScheme = (scheme: CustomScheme): Promise<boolean> => safeWrite(async () => { await (await openDatabase()).put('schemes', { ...scheme, updatedAt: changeTime(scheme.updatedAt) }); notifyLocalChange(); return true; });
export const deleteScheme = (id: string): Promise<boolean> => safeWrite(async () => { await (await openDatabase()).delete('schemes', id); await noteDeletion('scheme', id); return true; });
