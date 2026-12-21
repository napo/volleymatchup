// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { inferRoles, lineupFromFacts } from './infer-roles';

// From a real archive: the libero went in for 1 and 18; the setter 17 starts in column I.
const match = {
  lineups: [
    { six: ['17', '11', '18', '12', '14', '1'], setter: '17' },
    { six: ['14', '1', '17', '11', '18', '12'], setter: '17' },
  ],
  liberoFor: ['1', '18', '1', '18', '1'],
};

describe('roles proposed from the lineups and the libero', () => {
  it('PSC 5-1: setter, then outside, middle, opposite, outside, middle', () => {
    const r = inferRoles([match]);
    expect(Object.fromEntries(r)).toEqual({ 17: 'setter', 11: 'outside1', 18: 'middle2', 12: 'opposite', 14: 'outside2', 1: 'middle1' });
  });
  it('the libero changes win over a sequence that does not fit', () => {
    const r = inferRoles([match], 'PCS');
    expect(r.get('1')).toMatch(/^middle/);
    expect(r.get('18')).toMatch(/^middle/);
    expect(r.get('17')).toBe('setter');
    expect(r.get('12')).toBe('opposite');
  });
  it('4-2: the player in diagonal with the setter is the second setter', () => {
    expect(inferRoles([match], 'PSC', '4-2').get('12')).toBe('setter');
  });
  it('without the setter only the libero changes speak', () => {
    const r = inferRoles([{ lineups: [{ six: ['1', '2', '3', '4', '5', '6'], setter: null }], liberoFor: ['3'] }]);
    expect(Object.fromEntries(r)).toEqual({ 3: 'middle1' });
  });
});

describe('the starting six read from the files', () => {
  it('keeps the real order around the court: setter in column I starts in P1, then S1 C2 O S2 C1', () => {
    expect(lineupFromFacts([match])).toEqual({ byRole: { setter: '17', outside1: '11', middle2: '18', opposite: '12', outside2: '14', middle1: '1' }, setterPosition: 1 });
  });
  it('takes the latest match, and the setter column gives where he starts', () => {
    const later = { lineups: [{ six: ['14', '1', '17', '11', '18', '12'], setter: '17' }], liberoFor: [] };
    expect(lineupFromFacts([match, later])?.setterPosition).toBe(3);
  });
});
