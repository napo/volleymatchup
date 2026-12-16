// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Squad (roster) and lineup (the six used in a set). The roster and the lineup are separate:
// the same roster gives many lineups. The playing system (5-1 or 6-2) is declared on the team
// and on the lineup; for now it is a label the coach writes, the counts still follow the 5-1.
// The role sequence (PSC or PCS) belongs to the lineup.

import { ROTATING_ROLES } from '../roles';
import type { Role, RoleSequence } from '../roles';
import type { CourtPos } from '../rotation/types';

export type PlayingSystem = '5-1' | '6-2';

export interface Player {
  /** Stable internal id: never shown, never reused when the jersey number changes. */
  id: string;
  jersey: number;
  role: Role;
  /** Free text: a name, a nickname, a note of the coach ("la bionda", "battuta float corta"). */
  label: string;
  notes: string;
}

export interface Team {
  id: string;
  name: string;
  system: PlayingSystem;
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
  for (const role of [...ROTATING_ROLES, 'libero' as const]) {
    const p = team.players.find((pl) => pl.role === role);
    if (p) assignment[role] = p.id;
  }
  return { id: makeId(), teamId: team.id, name, system: team.system, sequence: 'PSC', assignment, setterPosition: 1, notes: '', updatedAt: now() };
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
