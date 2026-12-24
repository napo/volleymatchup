// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { ROTATING_ROLES, courtPositionOfRole, frontRowRoles, roleAtPosition, sequenceOf, settingPosition } from '../roles';
import type { CourtPos } from '../rotation/types';
import { faultsOfLayout, planOfMoment, resolveScheme, standardLayout } from './schemes';
import { checkPositionalFaults } from './faults';

const POS: CourtPos[] = [1, 2, 3, 4, 5, 6];

describe('roles', () => {
  it('puts the setter in his position and rotates the others', () => {
    for (const p of POS) expect(courtPositionOfRole('setter', p)).toBe(p);
  });
  it('is a permutation and roleAtPosition inverts courtPositionOfRole', () => {
    for (const sp of POS) {
      expect(new Set(ROTATING_ROLES.map((r) => courtPositionOfRole(r, sp))).size).toBe(6);
      for (const r of ROTATING_ROLES) expect(roleAtPosition(courtPositionOfRole(r, sp), sp)).toBe(r);
    }
  });
  it('keeps one of each pair in the front row', () => {
    for (const sp of POS) {
      const front = ROTATING_ROLES.filter((r) => [2, 3, 4].includes(courtPositionOfRole(r, sp))).map((r) => r.replace(/\d/, ''));
      expect(front.filter((r) => r === 'outside')).toHaveLength(1);
      expect(front.filter((r) => r === 'middle')).toHaveLength(1);
      expect(front.filter((r) => r === 'setter' || r === 'opposite')).toHaveLength(1);
    }
  });
  it('starts with setter in 1: S1 in 2, C2 in 3, O in 4, S2 in 5, C1 in 6', () => {
    expect(roleAtPosition(2, 1)).toBe('outside1');
    expect(roleAtPosition(3, 1)).toBe('middle2');
    expect(roleAtPosition(4, 1)).toBe('opposite');
  });
  it('PCS starts with setter in 1: C1 in 2, S2 in 3, O in 4, C2 in 5, S1 in 6', () => {
    expect(POS.map((pos) => roleAtPosition(pos, 1, 'PCS'))).toEqual(['setter', 'middle1', 'outside2', 'opposite', 'middle2', 'outside1']);
    expect(POS.map((pos) => roleAtPosition(pos, 1, 'PSC'))).toEqual(['setter', 'outside1', 'middle2', 'opposite', 'outside2', 'middle1']);
    for (const sp of POS) for (const r of ROTATING_ROLES) expect(roleAtPosition(courtPositionOfRole(r, sp, 'PCS'), sp, 'PCS')).toBe(r);
    expect(frontRowRoles(1, 'PSC')).toEqual(['opposite', 'middle2', 'outside1']);
    expect(frontRowRoles(1, 'PCS')).toEqual(['opposite', 'outside2', 'middle1']);
    expect(sequenceOf(null)).toBe('PSC');
    expect(sequenceOf({})).toBe('PSC');
    expect(sequenceOf({ sequence: 'PCS' })).toBe('PCS');
  });
});

describe('standard schemes', () => {
  it('have six players in every view and every setter position', () => {
    for (const sp of POS) for (const view of ['rotation', 'reception', 'attack', 'block', 'defense'] as const)
      expect(Object.keys(standardLayout({ view }, sp))).toHaveLength(6);
  });
  it('are free of positional faults at the service hit (rotation grid and reception)', () => {
    for (const sp of POS) {
      expect(faultsOfLayout(standardLayout({ view: 'rotation' }, sp), sp)).toEqual([]);
      expect(faultsOfLayout(standardLayout({ view: 'reception' }, sp), sp)).toEqual([]);
    }
  });
  it('PCS standard schemes are free of positional faults too', () => {
    for (const sp of POS) {
      expect(faultsOfLayout(standardLayout({ view: 'rotation' }, sp, 'PCS'), sp, 'PCS')).toEqual([]);
      expect(faultsOfLayout(standardLayout({ view: 'reception' }, sp, 'PCS'), sp, 'PCS')).toEqual([]);
      expect(Object.keys(standardLayout({ view: 'defense' }, sp, 'PCS'))).toHaveLength(6);
    }
  });
  it('moves the front row to the net positions by role', () => {
    for (const sp of POS) {
      const l = standardLayout({ view: 'attack' }, sp);
      for (const r of ROTATING_ROLES) {
        const p = courtPositionOfRole(r, sp);
        if (![2, 3, 4].includes(p)) continue;
        const group = r.replace(/\d/, '');
        const expected = group === 'outside' ? 14 : group === 'middle' ? 50 : 86;
        expect(l[r].x).toBe(expected);
      }
    }
  });
});

describe('faults and custom schemes', () => {
  it('detects front/back and left/right overlaps', () => {
    expect(checkPositionalFaults({ 4: { x: 10, y: 80 }, 5: { x: 10, y: 50 } })).toEqual([{ kind: 'frontBack', a: 4, b: 5 }]);
    expect(checkPositionalFaults({ 4: { x: 60, y: 20 }, 3: { x: 40, y: 20 } })).toEqual([{ kind: 'leftRight', a: 4, b: 3 }]);
    expect(checkPositionalFaults({ 4: { x: 10, y: 20 }, 5: { x: 10, y: 20 } })).toEqual([]);
  });
  it('uses the custom scheme where it exists and the standard one elsewhere, and says which', () => {
    const base = standardLayout({ view: 'reception' }, 1);
    const custom = { id: 'c', name: 'Mia', view: 'reception' as const, layouts: { 1: { ...base, setter: { x: 70, y: 60 } } }, updatedAt: '2026-01-01' };
    expect(resolveScheme({ view: 'reception', custom }, 1)).toMatchObject({ source: 'custom', name: 'Mia' });
    expect(resolveScheme({ view: 'reception', custom }, 2).source).toBe('standard');
    expect(resolveScheme({ view: 'attack', custom }, 1).source).toBe('standard');
  });
});

describe('moments', () => {
  it('never puts both teams in reception: one receives and the other defends or serves', () => {
    for (const aServes of [true, false]) {
      const p = planOfMoment('start', aServes);
      const receivers = [p.A, p.B].filter((c) => c.view === 'reception');
      expect(receivers).toHaveLength(1);
      expect((aServes ? p.A : p.B)).toEqual({ view: 'defense', context: 'afterServe' });
      expect(p.serverAtLine).toBe(true);
    }
  });
  it('lets the receiver attack against the defence of the server, and the server attack in the counter', () => {
    expect(planOfMoment('attack', true)).toMatchObject({ A: { view: 'defense' }, B: { view: 'attack' } });
    expect(planOfMoment('counter', true)).toMatchObject({ A: { view: 'attack' }, B: { view: 'defense', context: 'afterReception' } });
    expect(planOfMoment('block', false)).toMatchObject({ A: { view: 'block' }, B: { view: 'block' } });
  });
});

describe('teams with two setters', () => {
  const both = ['PSC', 'PCS'] as const;
  it('knows who sets: the front one in a 4-2, the back one in a 6-2', () => {
    expect(POS.map((p) => settingPosition(p, '5-1'))).toEqual([...POS]);
    expect(([1, 2, 3, 4, 5, 6] as const).map((p) => settingPosition(p, '4-2'))).toEqual([4, 2, 3, 4, 2, 3]);
    expect(([1, 2, 3, 4, 5, 6] as const).map((p) => settingPosition(p, '6-2'))).toEqual([1, 5, 6, 1, 5, 6]);
  });

  it('keeps the reception without positional faults in every rotation', () => {
    for (const system of ['4-2', '6-2'] as const) for (const seq of both) for (const sp of POS) {
      expect(faultsOfLayout(standardLayout({ view: 'reception' }, sp, seq, system), sp, seq)).toEqual([]);
    }
  });

  it('gives the second setter the spot of the setter when he is the one who sets', () => {
    // 6-2, first setter in 4: the second is in 1 and sets, so he stands where the setter in 1 of a 5-1 stands
    for (const view of ['reception', 'defense'] as const) {
      const five = standardLayout({ view }, 1);
      const six = standardLayout({ view }, 4, 'PSC', '6-2');
      expect(six.opposite).toEqual(five.setter);
      expect(six.setter).toEqual(five.opposite);
      expect(six.outside1).toEqual(five.outside2);
      expect(standardLayout({ view }, 1, 'PSC', '6-2')).toEqual(five);
    }
  });
});
