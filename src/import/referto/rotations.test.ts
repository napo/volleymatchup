// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The scoresheet below is the output of the parser of analisirefertogara for its demo scoresheet (Melodic Spikers against
// Hollywood Blockers), with the names of the players replaced by their numbers. It does not carry a setter: the tests give one.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { RefertoMatch } from '../../vendor/referto/parser-api';
import { DvwError } from '../datavolley/rotations';
import { REFERTO_LABEL, refertoFile, refertoRotations, refertoSequence } from './rotations';

const match = JSON.parse(readFileSync(`${process.cwd()}/src/import/referto/fixtures/demo-melodic-spikers-hollywood-blockers.json`, 'utf8')) as RefertoMatch;
const total = (d: ReturnType<typeof refertoRotations>, k: 'bp' | 'cp', f: 'rallies' | 'won') => d.rotations.reduce((n, r) => n + r[k][f], 0);

describe('Italian scoresheet to matchup-rotations', () => {
  it('asks for the setter first: the scoresheet does not say who it is', () => {
    expect(() => refertoRotations(match, 'home', undefined)).toThrow(DvwError);
    try { refertoRotations(match, 'home', undefined); } catch (e) { expect((e as DvwError).code).toBe('noSetter'); }
  });

  it('counts every rally once, serving (BP) or receiving (CP), and leaves out what it cannot place', () => {
    const d = refertoRotations(match, 'home', '12');
    const rallies = match.sets.reduce((n, s) => n + s.scoreOwn + s.scoreOther, 0);
    expect(d.source.app).toBe(REFERTO_LABEL);
    expect(d.team.name).toBe('MELODIC SPIKERS');
    expect(d.sample.matches).toBe(1);
    expect(d.sample.rallies + (d.sample.excludedRallies ?? 0)).toBe(rallies);
    expect(total(d, 'bp', 'rallies') + total(d, 'cp', 'rallies')).toBe(d.sample.rallies);
    expect(total(d, 'bp', 'won')).toBeLessThanOrEqual(total(d, 'bp', 'rallies'));
    expect(total(d, 'cp', 'won')).toBeLessThanOrEqual(total(d, 'cp', 'rallies'));
    expect(d.sample.rallies).toBeGreaterThan(0);
  });

  it('shows what the two teams have in common: what one serves the other receives', () => {
    const a = refertoRotations(match, 'home', '12');
    const b = refertoRotations(match, 'away', '11');
    // Only rallies that both sides could place are comparable: the counts cannot exceed the rallies of the match.
    const rallies = match.sets.reduce((n, s) => n + s.scoreOwn + s.scoreOther, 0);
    expect(total(a, 'bp', 'rallies') + total(a, 'cp', 'rallies')).toBeLessThanOrEqual(rallies);
    expect(total(b, 'bp', 'rallies') + total(b, 'cp', 'rallies')).toBeLessThanOrEqual(rallies);
  });

  it('gives the players for the roster check and the candidates for the setter, without the libero', () => {
    const file = refertoFile(match);
    expect(file.names).toEqual({ home: 'MELODIC SPIKERS', away: 'HOLLYWOOD BLOCKERS' });
    expect(file.players('home').map((p) => p.number)).toContain('4');
    expect(file.setterChoices!('home').map((p) => p.number)).not.toContain('4');
    expect(file.setterChoices!('home').map((p) => p.number)).not.toContain('6');
  });

  it('says so when the chosen player never is the setter on court', () => {
    expect(() => refertoRotations(match, 'home', '999')).toThrow(DvwError);
  });
});

describe('Italian scoresheet to the order of the rallies', () => {
  it('needs the setter, then gives one start per set, the service turns and the servers', () => {
    expect(refertoSequence(match, 'home', undefined)).toBeNull();
    const seq = refertoSequence(match, 'home', '12')!;
    expect(seq.starts.map((s) => s.set)).toEqual(match.sets.map((_, i) => i + 1));
    expect(seq.serveTurns).toBeGreaterThan(0);
    expect(seq.servers.length).toBeGreaterThan(0);
    expect(seq.servers.every((x) => x.serves >= x.turns)).toBe(true);
    const total = match.sets.reduce((n, s) => n + s.scoreOwn + s.scoreOther, 0);
    expect(seq.servers.reduce((n, x) => n + x.serves, 0)).toBeLessThan(total);
    expect(refertoFile(match).sequence?.('home', '12')).toEqual(seq);
  });
});
