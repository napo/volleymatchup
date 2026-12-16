// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Net matchups: who faces whom at the net AFTER the exchange of roles. Derived from the roles
// (theoretical), never from observed actions. The net position is not the rotation position:
// a front-row outside hitter stands in 4 whatever position he rotated into.

import { courtPositionOfRole, netPositionOfRole, ROTATING_ROLES } from '../roles';
import type { Role, RoleSequence } from '../roles';
import { NET_POSITIONS, facingNetPosition } from '../rotation/types';
import type { CourtPos, NetPosition } from '../rotation/types';

export interface NetSlot { net: NetPosition; role: Exclude<Role, 'libero'>; isSetter: boolean }

/** Front-row players of a team at their net positions (4, 3, 2). */
export function netSlots(setterPosition: CourtPos, sequence: RoleSequence = 'PSC'): NetSlot[] {
  const out: NetSlot[] = [];
  for (const role of ROTATING_ROLES) {
    const p = courtPositionOfRole(role, setterPosition, sequence);
    if (p !== 2 && p !== 3 && p !== 4) continue;
    const net = netPositionOfRole(role);
    if (net) out.push({ net, role, isSetter: role === 'setter' });
  }
  return out.sort((x, y) => y.net - x.net);
}

export interface NetPair {
  /** Net position of the first team (4 faces 2, 3 faces 3, 2 faces 4). */
  netA: NetPosition;
  netB: NetPosition;
  a: NetSlot;
  b: NetSlot;
  /** Structural flags, theoretical. No value judgement. */
  /** One of the two is the setter (he stands in 2, so he faces the outside hitter in 4: two setters never meet). */
  setterVsHitter: boolean;
}

export function netPairs(setterPositionA: CourtPos, setterPositionB: CourtPos, sequenceA: RoleSequence = 'PSC', sequenceB: RoleSequence = 'PSC'): NetPair[] {
  const a = netSlots(setterPositionA, sequenceA);
  const b = netSlots(setterPositionB, sequenceB);
  return NET_POSITIONS.map((netA) => {
    const netB = facingNetPosition(netA);
    const sa = a.find((s) => s.net === netA)!;
    const sb = b.find((s) => s.net === netB)!;
    return { netA, netB, a: sa, b: sb, setterVsHitter: sa.isSetter !== sb.isSetter };
  });
}
