// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Turns a lineup, a scheme layout and the selection into court tokens. Pure: no React, no DOM.

import { courtPositionOfRole, playedRole, ROTATING_ROLES, sequenceOf } from '../core/roles';
import type { Role, RoleSequence } from '../core/roles';
import { netPairs } from '../core/court/netpairs';
import type { AttackSystem, CourtPos } from '../core/rotation/types';
import type { Layout, RotatingRole } from '../core/schemes/schemes';
import type { Lineup, Player, Team } from '../core/team/team';
import type { CourtPair, CourtToken, Orientation, Side } from '../render/court/scene';
import { buildCourtScene } from '../render/court/scene';
import type { Scene } from '../render/scene';
import { planOfMoment, resolveScheme } from '../core/schemes/schemes';
import type { CustomScheme, Moment, SchemeChoice } from '../core/schemes/schemes';

export interface SideModel { team: Team | null; lineup: Lineup | null; setterPosition: CourtPos }
export interface Selection { side: Side; role: RotatingRole }

/** The playing system of a side: the lineup's, else the team's, else 5-1. */
export const systemOfSide = (model: Pick<SideModel, 'team' | 'lineup'> | null): AttackSystem => model?.lineup?.system ?? model?.team?.system ?? '5-1';

export function playerOf(model: SideModel, role: Role): Player | null {
  const id = model.lineup?.assignment[role];
  return (id && model.team?.players.find((p) => p.id === id)) || null;
}

/** The middle blocker the libero replaces: the one in the back row (5, 6, 1). Not the server: the libero never serves. */
export function liberoReplaces(setterPosition: CourtPos, serverAtLine: boolean, sequence: RoleSequence = 'PSC'): RotatingRole | null {
  for (const role of ['middle1', 'middle2'] as const) {
    const p = courtPositionOfRole(role, setterPosition, sequence);
    if ((p === 5 || p === 6 || p === 1) && !(serverAtLine && p === 1)) return role;
  }
  return null;
}

export function playerName(model: SideModel, role: Role, roleCode: (r: Role) => string): string {
  const p = playerOf(model, role);
  // only the number: the names read from the files are long and cover the court
  return p ? `#${p.jersey}` : roleCode(playedRole(role, systemOfSide(model)));
}

/** Who faces the selected player at the net, as role keys per side. Empty for a back-row player. */
export function facingOf(selection: Selection | null, a: CourtPos, b: CourtPos | null, sequenceA: RoleSequence = 'PSC', sequenceB: RoleSequence = 'PSC'): Record<Side, Set<string>> {
  const out: Record<Side, Set<string>> = { A: new Set(), B: new Set() };
  if (!selection || b === null) return out;
  for (const pair of netPairs(a, b, sequenceA, sequenceB)) {
    if (selection.side === 'A' && pair.a.role === selection.role) out.B.add(pair.b.role);
    if (selection.side === 'B' && pair.b.role === selection.role) out.A.add(pair.a.role);
  }
  return out;
}

export interface TokenArgs {
  side: Side;
  model: SideModel;
  layout: Layout;
  /** This team is the one that serves and the server stands behind the end line. */
  serverAtLine: boolean;
  liberoOn: boolean;
  captions: boolean;
  roleCode: (r: Role) => string;
  selection: Selection | null;
  facing: ReadonlySet<string>;
  paired: ReadonlySet<string>;
  faultRoles: ReadonlySet<string>;
}

export function tokensOf(args: TokenArgs): CourtToken[] {
  const { side, model } = args;
  const replaced = args.liberoOn ? liberoReplaces(model.setterPosition, args.serverAtLine, sequenceOf(model.lineup)) : null;
  return ROTATING_ROLES.map((role) => {
    const isLibero = role === replaced;
    const shown: Role = isLibero ? 'libero' : role;
    const p = playerOf(model, shown);
    const played = playedRole(shown, systemOfSide(model));
    // the caption says the role, never the name: on the court there is room only for the number
    const caption = args.captions ? args.roleCode(played) : undefined;
    return {
      key: role,
      spot: args.layout[role],
      jersey: p ? String(p.jersey) : args.roleCode(played),
      ...(caption ? { caption } : {}),
      setter: played === 'setter',
      libero: isLibero,
      server: args.serverAtLine && courtPositionOfRole(role, model.setterPosition, sequenceOf(model.lineup)) === 1,
      paired: args.paired.has(role),
      selected: (args.selection?.side === side && args.selection.role === role) || args.facing.has(role),
      fault: args.faultRoles.has(role),
    };
  });
}

export interface CourtLabels {
  ownName: string;
  oppName: string;
  tag: (n: number) => string;
  action: (choice: SchemeChoice) => string;
  roleCode: (r: Role) => string;
  title: string;
  description: string;
}

export interface CourtBuildInput {
  moment: Moment;
  aServes: boolean;
  own: SideModel;
  /** Null: the opponent is not drawn. */
  opp: SideModel | null;
  orientation: Orientation;
  liberoOn: boolean;
  captions: boolean;
  pairsOn: boolean;
  selection: Selection | null;
  /** Custom scheme and draft layout apply to OUR team only (a scheme drawn for us is never imposed on the opponent). */
  custom?: CustomScheme | null;
  draft?: Layout | null;
  labels: CourtLabels;
}

export interface CourtBuild {
  scene: Scene;
  plan: ReturnType<typeof planOfMoment>;
  ownLayout: Layout;
  ownSource: 'standard' | 'custom';
  ownSchemeName: string | null;
}

/** The court of one moment: both teams from their scheme, the pairs on the net, the selection. */
export function buildCourt(input: CourtBuildInput): CourtBuild {
  const { own, opp, labels } = input;
  const plan = planOfMoment(input.moment, input.aServes);
  const sequenceA = sequenceOf(own.lineup);
  const sequenceB = sequenceOf(opp?.lineup);
  const rA = resolveScheme({ ...plan.A, custom: input.custom ?? null }, own.setterPosition, sequenceA, systemOfSide(own));
  const ownLayout = input.draft ?? rA.layout;
  const layoutB = opp ? resolveScheme({ ...plan.B, custom: null }, opp.setterPosition, sequenceB, systemOfSide(opp)).layout : null;
  const pairs = opp ? netPairs(own.setterPosition, opp.setterPosition, sequenceA, sequenceB) : [];
  const showPairs = opp !== null && input.pairsOn;
  const pairedA = new Set<string>(showPairs ? pairs.map((p) => p.a.role) : []);
  const pairedB = new Set<string>(showPairs ? pairs.map((p) => p.b.role) : []);
  const facing = facingOf(input.selection, own.setterPosition, opp ? opp.setterPosition : null, sequenceA, sequenceB);
  const base = { liberoOn: input.liberoOn, captions: input.captions, roleCode: labels.roleCode, selection: input.selection };
  const courtPairs: CourtPair[] = showPairs && opp
    ? pairs.map((p) => ({ netA: p.netA, netB: p.netB, a: playerTag(own, p.a.role, labels.roleCode), b: playerTag(opp, p.b.role, labels.roleCode) }))
    : [];
  const scene = buildCourtScene({
    orientation: input.orientation,
    a: {
      name: labels.ownName, tag: labels.tag(own.setterPosition), action: labels.action(plan.A),
      tokens: tokensOf({ ...base, side: 'A', model: own, layout: ownLayout, serverAtLine: plan.serverAtLine && input.aServes, facing: facing.A, paired: pairedA, faultRoles: new Set() }),
    },
    b: opp && layoutB ? {
      name: labels.oppName, tag: labels.tag(opp.setterPosition), action: labels.action(plan.B),
      tokens: tokensOf({ ...base, side: 'B', model: opp, layout: layoutB, serverAtLine: plan.serverAtLine && !input.aServes, facing: facing.B, paired: pairedB, faultRoles: new Set() }),
    } : null,
    pairs: courtPairs,
    title: labels.title,
    description: labels.description,
  });
  return { scene, plan, ownLayout, ownSource: rA.source, ownSchemeName: rA.name };
}

/** Text of a pair tag: the jersey number, or the role code when there is no player. */
export function playerTag(model: SideModel, role: Role, roleCode: (r: Role) => string): string {
  const p = playerOf(model, role);
  return p ? String(p.jersey) : roleCode(playedRole(role, systemOfSide(model)));
}
