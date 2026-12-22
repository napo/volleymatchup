// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inferRoles, lineupFromFacts } from '../../core/team/infer-roles';
import { DvwError, dvwPlayers, dvwRoleFacts, dvwRotations, dvwSequence, readDvw } from './rotations';

// Fictitious demo match (Hollywood Blockers against Melodic Spikers) from OpenVolleyScout: 3 sets, 25-20 25-23 30-28.
const bytes = new Uint8Array(readFileSync(new URL('./fixtures/demo-hollywood-blockers-melodic-spikers.dvw', import.meta.url)));
const file = readDvw(bytes);
const TOTAL_POINTS = 25 + 20 + 25 + 23 + 30 + 28;

const sum = (d: ReturnType<typeof dvwRotations>, k: 'bp' | 'cp', f: 'rallies' | 'won') => d.rotations.reduce((n, r) => n + r[k][f], 0);

describe('Data Volley file to rotation counts', () => {
  it('reads the two teams of the file', () => {
    expect(file.names.home).toBe('Melodic Spikers');
    expect(file.names.away).toBe('Hollywood Blockers');
  });

  it('counts one rally per point, none lost: used plus excluded equals the points of the sets', () => {
    for (const side of ['home', 'away'] as const) {
      const d = dvwRotations(file, side);
      expect(d.sample.rallies + (d.sample.excludedRallies ?? 0)).toBe(TOTAL_POINTS);
      expect(d.sample.sets).toBe(3);
      expect(d.sample.matches).toBe(1);
      expect(sum(d, 'bp', 'rallies') + sum(d, 'cp', 'rallies')).toBe(d.sample.rallies);
    }
  });

  it('is consistent between the two teams: what one serves the other receives, and every rally has one winner', () => {
    const home = dvwRotations(file, 'home');
    const away = dvwRotations(file, 'away');
    expect(sum(home, 'bp', 'rallies')).toBe(sum(away, 'cp', 'rallies'));
    expect(sum(home, 'cp', 'rallies')).toBe(sum(away, 'bp', 'rallies'));
    expect(sum(home, 'bp', 'won') + sum(away, 'cp', 'won')).toBe(sum(home, 'bp', 'rallies'));
    expect(sum(home, 'cp', 'won') + sum(away, 'bp', 'won')).toBe(sum(home, 'cp', 'rallies'));
    // Nothing is left out in this file, so the rallies won are exactly the points of the sets: 25+25+30 and 20+23+28.
    expect(home.sample.excludedRallies).toBe(0);
    const won = (d: typeof home) => sum(d, 'bp', 'won') + sum(d, 'cp', 'won');
    expect(won(home)).toBe(80);
    expect(won(away)).toBe(71);
  });

  it('has the six rotations and rates that never exceed the rallies', () => {
    const d = dvwRotations(file, 'away');
    expect(d.rotations.map((r) => r.setterPosition)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const r of d.rotations) { expect(r.bp.won).toBeLessThanOrEqual(r.bp.rallies); expect(r.cp.won).toBeLessThanOrEqual(r.cp.rallies); }
  });

  it('lists the players of a team for the roster check', () => {
    const players = dvwPlayers(file, 'away');
    expect(players.length).toBeGreaterThanOrEqual(12);
    expect(players.map((p) => p.number)).toContain('12');
  });

  it('rejects what is not a scout file, and a file with no rallies', () => {
    expect(() => readDvw('questo non è un file dvw')).toThrow(DvwError);
    expect(() => readDvw(new Uint8Array([1, 2, 3]))).toThrow(DvwError);
  });
});

describe('Data Volley file to the order of the rallies', () => {
  it('takes one start per set, and as many serves as the serving rallies of the team', () => {
    const file = readDvw(bytes);
    for (const side of ['home', 'away'] as const) {
      const seq = dvwSequence(file, side)!;
      const d = dvwRotations(file, side);
      expect(seq.starts.length).toBe(d.sample.sets);
      expect(seq.starts.every((s) => s.setterPosition !== null)).toBe(true);
      expect(new Set(seq.starts.map((s) => s.set)).size).toBe(seq.starts.length);
      const serves = seq.servers.reduce((n, x) => n + x.serves, 0);
      expect(serves).toBeLessThanOrEqual(d.rotations.reduce((n, r) => n + r.bp.rallies, 0) + (d.sample.excludedRallies ?? 0));
      expect(seq.serveTurns).toBeGreaterThan(0);
      expect(seq.servers.reduce((n, x) => n + x.turns, 0)).toBeLessThanOrEqual(seq.serveTurns);
    }
    // in each set exactly one team serves first
    const h = dvwSequence(file, 'home')!.starts;
    const a = dvwSequence(file, 'away')!.starts;
    h.forEach((s, i) => expect(s.serving).toBe(!a[i]!.serving));
  });
});

describe('roles from a Data Volley file', () => {
  it('reads the six at the first serve of each set, with the setter of the file', () => {
    expect(dvwRoleFacts(file, 'home').lineups).toEqual([
      { six: ['14', '1', '19', '11', '4', '18'], setter: '14' },
      { six: ['19', '11', '4', '18', '14', '1'], setter: '14' },
      { six: ['14', '1', '19', '11', '4', '18'], setter: '14' },
    ]);
    expect(dvwRoleFacts(file, 'away').lineups[0]).toEqual({ six: ['10', '4', '14', '17', '12', '13'], setter: '10' });
  });
  it('gives the roster roles, the liberos and the starting six of the file', () => {
    const facts = dvwRoleFacts(file, 'home');
    const roles = inferRoles([facts]);
    expect(['14', '11', '19', '18', '1', '4'].map((n) => roles.get(n))).toEqual(['setter', 'opposite', 'middle1', 'middle1', 'outside1', 'outside1']);
    expect(roles.get('6')).toBe('setter');
    expect(roles.has('10')).toBe(false);
    expect(dvwPlayers(file, 'home').filter((p) => p.libero).map((p) => p.number)).toEqual(['10', '20']);
    expect(lineupFromFacts([facts])).toMatchObject({ byRole: { setter: '14', opposite: '11' }, setterPosition: 1 });
  });
});
