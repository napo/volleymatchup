// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Squad (roster) and lineup (the six used in a set). The roster and the lineup are separate:
// the same roster gives many lineups. The playing system (5-1 or 4-2) is declared on the team
// and on the lineup; for now it is a label the coach writes, the counts still follow the 5-1.
// The role sequence (PSC or PCS) belongs to the lineup.

import type { RoleSource } from './role-source';
import type { FileLineup } from './infer-roles';
import { ROTATING_ROLES, rosterRole } from '../roles';
import type { Role, RoleSequence } from '../roles';
import type { CourtPos } from '../rotation/types';

export type PlayingSystem = '5-1' | '4-2' | '6-2';
export const PLAYING_SYSTEMS: readonly PlayingSystem[] = ['5-1', '4-2', '6-2'];

/** The playing system as stored; anything unknown is the 5-1. */
export const playingSystemOf = (v: unknown): PlayingSystem => (v === '4-2' || v === '6-2' ? v : '5-1');

export interface Player {
  /** Stable internal id: never shown, never reused when the jersey number changes. */
  id: string;
  jersey: number;
  role: Role;
  /** Free text: a name, a nickname, a note of the coach ("la bionda", "battuta float corta"). */
  label: string;
  notes: string;
  /** Where the role comes from: the coach, or deduced from the files (to check). Absent in players saved before: the coach's. */
  roleSource?: RoleSource;
}

export interface Team {
  id: string;
  name: string;
  system: PlayingSystem;
  /** Role order around the court used by the team; a new lineup starts from it. Absent in teams saved before: PSC. */
  sequence?: RoleSequence;
  /** The starting six of the latest imported match (jersey of each role, setter position): the real order a new lineup starts from. */
  fileLineup?: FileLineup;
  players: Player[];
  notes: string;
  /** Marks the built-in fictitious example data. */
  demo?: boolean;
  updatedAt: string;
}

export interface Lineup {
  id: string;
  teamId: string;
  name: string;
  system: PlayingSystem;
  /** Role order around the court. Absent in lineups saved before sequences existed: PSC. */
  sequence?: RoleSequence;
  /** Player id by role. The libero is optional. */
  assignment: Partial<Record<Role, string>>;
  /** Setter position (rotation position of the setter) at the start of the set. */
  setterPosition: CourtPos;
  notes: string;
  updatedAt: string;
  /** Made by MatchUp (from the roster and the imported files) and never edited: it follows the team when the roster changes. */
  auto?: boolean;
}

export const makeId = (): string => globalThis.crypto.randomUUID();
const now = (): string => new Date().toISOString();

export function newPlayer(jersey: number, role: Role, label = ''): Player {
  return { id: makeId(), jersey, role, label, notes: '' };
}

export function newTeam(name: string): Team {
  return { id: makeId(), name, system: '5-1', players: [], notes: '', updatedAt: now() };
}

/** A lineup filled with the first player of each role in the roster: quick start, then the coach edits. */
export function lineupFromRoster(team: Team, name: string): Lineup {
  const assignment: Partial<Record<Role, string>> = {};
  const used = new Set<string>();
  // the six of the latest imported match first: it gives the real order around the court
  for (const [role, jersey] of Object.entries(team.fileLineup?.byRole ?? {}) as Array<[Role, string]>) {
    const p = team.players.find((pl) => !used.has(pl.id) && String(pl.jersey) === jersey);
    if (p) { assignment[role] = p.id; used.add(p.id); }
  }
  // then the roster, which says only the role (outside, middle): the first two of each go to 1 and 2
  for (const role of ['setter', 'opposite', 'outside1', 'outside2', 'middle1', 'middle2', 'libero'] as const) {
    if (assignment[role]) continue;
    const p = team.players.find((pl) => !used.has(pl.id) && rosterRole(pl.role) === (role === 'opposite' && team.system !== '5-1' ? 'setter' : rosterRole(role)));
    if (p) { assignment[role] = p.id; used.add(p.id); }
  }
  // still empty roles (a roster whose roles are not checked yet): the other players, so the court shows numbers, not letters
  for (const role of ['setter', 'opposite', 'outside1', 'outside2', 'middle1', 'middle2'] as const) {
    if (assignment[role]) continue;
    const p = team.players.find((pl) => !used.has(pl.id) && pl.role !== 'libero');
    if (p) { assignment[role] = p.id; used.add(p.id); }
  }
  return { id: makeId(), teamId: team.id, name, system: team.system, sequence: team.sequence ?? 'PSC', assignment, setterPosition: team.fileLineup?.setterPosition ?? 1, notes: '', updatedAt: now() };
}

export function duplicateLineup(lineup: Lineup, name: string): Lineup {
  return { ...lineup, id: makeId(), name, assignment: { ...lineup.assignment }, updatedAt: now() };
}

export type LineupIssue =
  | { kind: 'missingRole'; role: Role }
  | { kind: 'unknownPlayer'; role: Role }
  | { kind: 'duplicatePlayer'; playerId: string }
  | { kind: 'duplicateJersey'; jersey: number };

/** Problems of a roster and lineup. A missing libero is not an issue: the libero is optional. */
export function lineupIssues(team: Team, lineup: Lineup): LineupIssue[] {
  const out: LineupIssue[] = [];
  const ids = new Set(team.players.map((p) => p.id));
  const used = new Map<string, number>();
  for (const role of ROTATING_ROLES) {
    const id = lineup.assignment[role];
    if (!id) out.push({ kind: 'missingRole', role });
    else if (!ids.has(id)) out.push({ kind: 'unknownPlayer', role });
  }
  for (const id of Object.values(lineup.assignment)) if (id) used.set(id, (used.get(id) ?? 0) + 1);
  for (const [playerId, n] of used) if (n > 1) out.push({ kind: 'duplicatePlayer', playerId });
  const seen = new Set<number>();
  for (const p of team.players) {
    if (seen.has(p.jersey) && !out.some((i) => i.kind === 'duplicateJersey' && i.jersey === p.jersey)) out.push({ kind: 'duplicateJersey', jersey: p.jersey });
    seen.add(p.jersey);
  }
  return out;
}

/** The demonstration squads (Hollywood Blockers, Melodic Spikers), see demo.ts. */
export { demoSetup } from './demo';
