// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Schemes: where the six players stand in each VIEW, for a given setter position.
// A scheme is STANDARD (from the OpenVolleyScout defaults, not observed data) or CUSTOM (drawn by the
// coach, saved in the archive). Rotation position and effective position are kept apart: the
// 'attack' and 'block' views move the front row to the net positions 4-3-2 by ROLE.

import type { AttackSystem, CourtPos } from '../rotation/types';
import { DIAGONAL_ROLE, ROTATING_ROLES, courtPositionOfRole, netPositionOfRole, roleAtPosition, settingPosition } from '../roles';
import type { Role, RoleSequence } from '../roles';
import { STANDARD_DEFENSE_AFTER_RECEPTION, STANDARD_DEFENSE_AFTER_SERVE, STANDARD_RECEPTION } from './standard-data';
import type { SchemeTable } from './standard-data';
import { checkPositionalFaults } from './faults';
import type { PositionalFault, Spot } from './faults';

export type SchemeView = 'rotation' | 'reception' | 'attack' | 'block' | 'defense';

/** Only these views can be customised and saved (the others follow from the rotation by rule). */
export const EDITABLE_VIEWS: readonly SchemeView[] = ['reception', 'defense'];

export type SchemeSource = 'standard' | 'custom';
export type RotatingRole = Exclude<Role, 'libero'>;
export type Layout = Readonly<Record<RotatingRole, Spot>>;

/** Columns and rows of the nominal rotation grid (same as OpenVolleyScout COLUMN_X). */
const COLUMN_X: Record<CourtPos, number> = { 1: 82, 2: 82, 3: 50, 4: 18, 5: 18, 6: 50 };
const FRONT_Y = 22;
const BACK_Y = 70;
const rowY = (p: CourtPos): number => (p === 2 || p === 3 || p === 4 ? FRONT_Y : BACK_Y);
const NET_X: Record<2 | 3 | 4, number> = { 4: 14, 3: 50, 2: 86 };

function fromTable(table: SchemeTable, setterPosition: CourtPos, sequence: RoleSequence): Layout {
  const standard = {} as Record<RotatingRole, Spot>;
  for (const [role, x, y] of table[setterPosition]) if (role !== 'libero') standard[role] = { x, y };
  if (sequence === 'PSC') return standard;
  // The standard tables are drawn for PSC. The shape of a scheme belongs to the rotation
  // positions, so in PCS each role takes the spot of the role standing in its position in PSC.
  const out = {} as Record<RotatingRole, Spot>;
  for (const role of ROTATING_ROLES) {
    const position = courtPositionOfRole(role, setterPosition, sequence);
    out[role] = standard[roleAtPosition(position, setterPosition, 'PSC')];
  }
  return out;
}

/**
 * The standard tables are drawn for the 5-1. A 4-2 is read as a 5-1 with the setter always in the front row and a 6-2 as one with the
 * setter always in the back row: when the one who sets is the second setter, the table is the one of his position and each player takes
 * the spot of the one in diagonal. A model, not an observed scheme.
 */
function tableOfSystem(table: SchemeTable, setterPosition: CourtPos, sequence: RoleSequence, system: AttackSystem): Layout {
  const setting = settingPosition(setterPosition, system);
  const layout = fromTable(table, setting, sequence);
  if (setting === setterPosition) return layout;
  return Object.fromEntries(ROTATING_ROLES.map((role) => [role, layout[DIAGONAL_ROLE[role]]])) as Layout;
}

/** Nominal positions: each role on its rotation position. */
function rotationLayout(setterPosition: CourtPos, sequence: RoleSequence): Layout {
  const out = {} as Record<RotatingRole, Spot>;
  for (const role of ROTATING_ROLES) {
    const p = courtPositionOfRole(role, setterPosition, sequence);
    out[role] = { x: COLUMN_X[p], y: rowY(p) };
  }
  return out;
}

/**
 * Attack and block: the front row goes to the net position of its role (4 outside, 3 middle, 2 opposite or setter);
 * the back row stays on the rotation grid. Block stands closer to the net.
 */
function netLayout(setterPosition: CourtPos, depth: number, sequence: RoleSequence): Layout {
  const base = rotationLayout(setterPosition, sequence);
  const out = { ...base } as Record<RotatingRole, Spot>;
  for (const role of ROTATING_ROLES) {
    const p = courtPositionOfRole(role, setterPosition, sequence);
    const net = rowY(p) === FRONT_Y ? netPositionOfRole(role) : null;
    if (net === 2 || net === 3 || net === 4) out[role] = { x: NET_X[net], y: depth };
  }
  return out;
}

export interface CustomScheme {
  id: string;
  name: string;
  view: 'reception' | 'defense';
  /** Defence has two contexts, reception has none. */
  context?: 'afterServe' | 'afterReception';
  /** Positions by setter position. A missing position falls back to the standard scheme. */
  layouts: Partial<Record<CourtPos, Layout>>;
  updatedAt: string;
}

export interface SchemeChoice { view: SchemeView; /** For defence: after serving (break point) or after receiving (side-out). */ context?: 'afterServe' | 'afterReception'; custom?: CustomScheme | null }

export interface ResolvedScheme { layout: Layout; source: SchemeSource; name: string | null }

export function resolveScheme(choice: SchemeChoice, setterPosition: CourtPos, sequence: RoleSequence = 'PSC', system: AttackSystem = '5-1'): ResolvedScheme {
  const c = choice.custom;
  if (c && c.view === choice.view && (choice.view !== 'defense' || c.context === choice.context)) {
    const own = c.layouts[setterPosition];
    if (own) return { layout: own, source: 'custom', name: c.name };
  }
  return { layout: standardLayout(choice, setterPosition, sequence, system), source: 'standard', name: null };
}

export function standardLayout(choice: SchemeChoice, setterPosition: CourtPos, sequence: RoleSequence = 'PSC', system: AttackSystem = '5-1'): Layout {
  switch (choice.view) {
    case 'rotation': return rotationLayout(setterPosition, sequence);
    case 'reception': return tableOfSystem(STANDARD_RECEPTION, setterPosition, sequence, system);
    case 'attack': return netLayout(setterPosition, 12, sequence);
    case 'block': return netLayout(setterPosition, 6, sequence);
    case 'defense': return tableOfSystem(choice.context === 'afterReception' ? STANDARD_DEFENSE_AFTER_RECEPTION : STANDARD_DEFENSE_AFTER_SERVE, setterPosition, sequence, system);
  }
}

/** Faults of a layout (by role), as pairs of ROLES and rotation positions. Only meaningful for reception. */
export function faultsOfLayout(layout: Layout, setterPosition: CourtPos, sequence: RoleSequence = 'PSC'): Array<PositionalFault & { roleA: RotatingRole; roleB: RotatingRole }> {
  const byPos: Partial<Record<CourtPos, Spot>> = {};
  const roleAt: Partial<Record<CourtPos, RotatingRole>> = {};
  for (const role of ROTATING_ROLES) {
    const p = courtPositionOfRole(role, setterPosition, sequence);
    byPos[p] = layout[role];
    roleAt[p] = role;
  }
  return checkPositionalFaults(byPos).map((f) => ({ ...f, roleA: roleAt[f.a] as RotatingRole, roleB: roleAt[f.b] as RotatingRole }));
}

/**
 * A moment of the rally and what each team does in it. One team serves, the other receives: when one
 * is in reception the other is in defence (OpenVolleyScout does the same: the serving side uses its
 * defence scheme, the server standing behind the end line).
 *  - rotation: both on the nominal grid;
 *  - start: the serving team (server at the line, then defence) against the reception;
 *  - attack: the receiving team attacks from the net positions, the serving team defends;
 *  - block: both at the net positions by role (the matchups);
 *  - counter: the serving team attacks after the defence, the receiving team defends.
 */
export type Moment = 'rotation' | 'start' | 'attack' | 'block' | 'counter';
export const MOMENTS: readonly Moment[] = ['start', 'attack', 'counter', 'rotation'];

export interface MomentPlan { A: SchemeChoice; B: SchemeChoice; /** The server stands behind the end line. */ serverAtLine: boolean; }

export function planOfMoment(moment: Moment, aServes: boolean): MomentPlan {
  const serving: SchemeChoice = { view: 'defense', context: 'afterServe' };
  const receiving: SchemeChoice = { view: 'reception' };
  const pick = (server: SchemeChoice, receiver: SchemeChoice): { A: SchemeChoice; B: SchemeChoice } => (aServes ? { A: server, B: receiver } : { A: receiver, B: server });
  switch (moment) {
    case 'rotation': return { A: { view: 'rotation' }, B: { view: 'rotation' }, serverAtLine: false };
    case 'start': return { ...pick(serving, receiving), serverAtLine: true };
    case 'attack': return { ...pick(serving, { view: 'attack' }), serverAtLine: false };
    case 'block': return { A: { view: 'block' }, B: { view: 'block' }, serverAtLine: false };
    case 'counter': return { ...pick({ view: 'attack' }, { view: 'defense', context: 'afterReception' }), serverAtLine: false };
  }
}
