// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { RefertoMatch, RefertoSet } from '../../vendor/referto/parser-api';
import { inferSetters, refertoRoleFacts } from './infer-setters';
import { inferRoles } from '../../core/team/infer-roles';
import { refertoSequence } from './rotations';

const demo = JSON.parse(readFileSync(`${process.cwd()}/src/import/referto/fixtures/demo-melodic-spikers-hollywood-blockers.json`, 'utf8')) as RefertoMatch;

const empty = () => Array.from({ length: 6 }, () => ({ in: '', scoreIn: '', scoreOut: '' }));
const lib = (players: string[]) => players.map((player, i) => ({ step: i + 1, player, libero: '7' }));
/** A sheet of the home team only: lineups (columns I-VI), whom the libero replaced and the substitutions per column. */
function sheet(sets: { lineup: string[]; libero: string[]; subs?: Record<number, { in: string; at: string }> }[]): RefertoMatch {
  return {
    championship: '', team: 'A', opponent: 'B', date: '2026-01-01', roster: [], opponentRoster: [], importWarnings: [],
    sets: sets.map((s, i) => {
      const subs = empty();
      for (const [c, x] of Object.entries(s.subs ?? {})) subs[Number(c)] = { in: x.in, scoreIn: x.at, scoreOut: '' };
      return { number: i + 1, own: [], other: [], lineup: s.lineup, opponentLineup: [], scoreOwn: 25, scoreOther: 20,
        liberoReplacements: lib(s.libero), opponentLiberoReplacements: [], substitutions: subs, opponentSubstitutions: empty() } as RefertoSet;
    }),
  };
}

describe('setters deduced from the scoresheet', () => {
  it('finds the diagonal next to the middles the libero replaced, and picks who starts in P1', () => {
    // P S1 C2 O S2 C1: setter 1, opposite 4, middles 3 and 6.
    const m = sheet([
      { lineup: ['1', '2', '3', '4', '5', '6'], libero: ['3', '6'] },
      { lineup: ['6', '1', '2', '3', '4', '5'], libero: ['6', '3'] },
    ]);
    expect(inferSetters(m, 'home')).toEqual({ setters: ['1'], pair: ['1', '4'], how: 'deduced', assumed: true });
  });

  it('adds the second setter: in the setter\'s column, or in the opposite\'s column in a double change', () => {
    const single = sheet([{ lineup: ['1', '2', '3', '4', '5', '6'], libero: ['3'], subs: { 0: { in: '11', at: '10:12' } } }]);
    expect(inferSetters(single, 'home')?.setters).toEqual(['1', '11']);
    const double = sheet([{ lineup: ['1', '2', '3', '4', '5', '6'], libero: ['6'], subs: { 0: { in: '14', at: '18:20' }, 3: { in: '11', at: '18:20' } } }]);
    expect(inferSetters(double, 'home')?.setters).toEqual(['1', '11']);
  });

  it('leaves the choice to the coach when both of the diagonal start in P1 as often', () => {
    const m = sheet([
      { lineup: ['1', '2', '3', '4', '5', '6'], libero: ['3'] },
      { lineup: ['4', '5', '6', '1', '2', '3'], libero: ['6'] },
    ]);
    expect(inferSetters(m, 'home')).toEqual({ setters: [], pair: ['1', '4'], how: 'deduced', assumed: true });
  });

  it('says nothing without libero exchanges, and trusts the "p" mark of the roster first', () => {
    expect(inferSetters(sheet([{ lineup: ['1', '2', '3', '4', '5', '6'], libero: [] }]), 'home')).toBeNull();
    const marked = { ...sheet([{ lineup: ['1', '2', '3', '4', '5', '6'], libero: ['3'] }]), roster: [{ number: 9, name: 'X', isSetter: true }] };
    expect(inferSetters(marked, 'home')).toEqual({ setters: ['9'], pair: null, how: 'marked' });
  });

  it('on the demo sheet proposes the setter and the second setter who came in with a double change', () => {
    expect(inferSetters(demo, 'home')).toEqual({ setters: ['17', '15'], pair: ['17', '5'], how: 'deduced', assumed: true });
    expect(inferSetters(demo, 'away')).toEqual({ setters: ['17', '44'], pair: ['17', '12'], how: 'deduced', assumed: true });
  });

  it('reads the start of every set from the setter\'s column in the lineup', () => {
    const starts = refertoSequence(demo, 'home', '17,15')?.starts.map((s) => s.setterPosition);
    // lineups: 17 in column I in sets 1, 3, 5 and in column II in sets 2 and 4
    expect(starts).toEqual([1, 2, 1, 2, 1]);
  });

  it('reads the diagonal by the role order of the team: PSC after the middles, PCS before them', () => {
    // P C1 S2 O C2 S1: setter 1, middles 2 and 5, opposite 4; outside hitters 3 and 6 follow the middles.
    const m = sheet([
      { lineup: ['1', '2', '3', '4', '5', '6'], libero: ['2', '5'] },
      { lineup: ['1', '2', '3', '4', '5', '6'], libero: ['5', '2'] },
    ]);
    expect(inferSetters(m, 'home', 'PCS')).toEqual({ setters: ['1'], pair: ['1', '4'], how: 'deduced' });
    expect(inferSetters(m, 'home', 'PSC')?.pair?.slice().sort()).toEqual(['3', '6']);
    expect(inferSetters(m, 'home')?.assumed).toBe(true);
  });
});

describe('roles proposed from the scoresheet', () => {
  it('reads the lineups with the setter and the libero changes, and gives setter, opposite and middles', () => {
    const facts = refertoRoleFacts(demo, 'home', ['17']);
    expect(facts.lineups.length).toBe(demo.sets.length);
    expect(facts.lineups.every((l) => l.six.length === 6)).toBe(true);
    expect(facts.liberoFor.length).toBeGreaterThan(0);
    const roles = inferRoles([facts]);
    expect(roles.get('17')).toBe('setter');
    expect(roles.get('5')).toBe('opposite');
    for (const n of new Set(facts.liberoFor)) expect(roles.get(n)).toMatch(/^middle/);
  });
});
