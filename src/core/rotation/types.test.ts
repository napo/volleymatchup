// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
  ROTATION_INDEXES, ROTATION_SETTER_POSITIONS, attackStructureOf, attackStructureOfRotation, facingNetPosition, netPositionOfGroup,
  nextRotation, rotationIndexFromSetterPosition, setterPositionOfRotation, shiftRotation,
} from './types';
import type { CourtPos, RotationIndex } from './types';

describe('rotation model', () => {
  it('advances P1 -> P6 -> P5 -> P4 -> P3 -> P2 -> P1', () => {
    const seen: number[] = [];
    let r: RotationIndex = 0;
    for (let i = 0; i < 7; i += 1) { seen.push(setterPositionOfRotation(r)); r = nextRotation(r); }
    expect(seen).toEqual([1, 6, 5, 4, 3, 2, 1]);
  });

  it('maps setter positions to indexes and back', () => {
    for (const r of ROTATION_INDEXES) expect(rotationIndexFromSetterPosition(setterPositionOfRotation(r))).toBe(r);
    expect(rotationIndexFromSetterPosition(7)).toBeNull();
    expect(ROTATION_SETTER_POSITIONS).toEqual([1, 6, 5, 4, 3, 2]);
  });

  it('shifts rotations in both directions', () => {
    expect(shiftRotation(0, -1)).toBe(5);
    expect(shiftRotation(5, 1)).toBe(0);
    expect(shiftRotation(2, 12)).toBe(2);
  });

  it('classifies ATT2 / ATT3 in the 5-1 from the setter position', () => {
    const expected: Record<CourtPos, 'ATT2' | 'ATT3'> = { 1: 'ATT3', 6: 'ATT3', 5: 'ATT3', 4: 'ATT2', 3: 'ATT2', 2: 'ATT2' };
    for (const position of [1, 2, 3, 4, 5, 6] as CourtPos[]) expect(attackStructureOf(position)).toBe(expected[position]);
    expect(ROTATION_INDEXES.map((r) => attackStructureOfRotation(r))).toEqual(['ATT3', 'ATT3', 'ATT3', 'ATT2', 'ATT2', 'ATT2']);
  });

  it('puts players at the net by role and pairs 4 with 2, 3 with 3', () => {
    expect(netPositionOfGroup('outside')).toBe(4);
    expect(netPositionOfGroup('middle')).toBe(3);
    expect(netPositionOfGroup('opposite')).toBe(2);
    expect(netPositionOfGroup('setter')).toBe(2);
    expect(netPositionOfGroup('libero')).toBeNull();
    expect(netPositionOfGroup(null)).toBeNull();
    expect([4, 3, 2].map((p) => facingNetPosition(p as 4 | 3 | 2))).toEqual([2, 3, 4]);
  });
});

describe('front row roles', () => {
  it('lists the roles in positions 4, 3, 2 and never the libero', async () => {
    const { frontRowRoles } = await import('../roles');
    expect(frontRowRoles(1)).toEqual(['opposite', 'middle2', 'outside1']);
    expect(frontRowRoles(4)).toEqual(['setter', 'middle1', 'outside2']);
    for (const p of [1, 2, 3, 4, 5, 6] as const) {
      const roles = frontRowRoles(p);
      expect(new Set(roles).size).toBe(3);
      expect(roles).not.toContain('libero');
      expect(roles.includes('setter')).toBe(p === 4 || p === 3 || p === 2);
    }
  });
});

describe('ATT2/ATT3 by playing system', () => {
  it('5-1 alternates, 4-2 is always ATT2, 6-2 always ATT3', () => {
    expect(ROTATION_INDEXES.map((r) => attackStructureOfRotation(r, '5-1'))).toEqual(['ATT3', 'ATT3', 'ATT3', 'ATT2', 'ATT2', 'ATT2']);
    expect(new Set(ROTATION_INDEXES.map((r) => attackStructureOfRotation(r, '4-2')))).toEqual(new Set(['ATT2']));
    expect(new Set(ROTATION_INDEXES.map((r) => attackStructureOfRotation(r, '6-2')))).toEqual(new Set(['ATT3']));
  });
});
