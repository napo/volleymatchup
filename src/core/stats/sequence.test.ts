// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { sanitizeSequence, matchSequenceOf, type SequenceRally } from './sequence';

const r = (set: number, P: number | null, serving: boolean, server: string | null = null): SequenceRally => ({ set, P, serving, server });

describe('matchSequenceOf', () => {
  it('is null without rallies', () => {
    expect(matchSequenceOf([])).toBeNull();
  });

  it('takes the start of each set, counts the service turns and the serves of each server', () => {
    const s = matchSequenceOf([
      r(1, 1, true, '7'), r(1, 1, true, '7'), r(1, 1, false), r(1, 6, true, '10'), r(1, 6, false),
      r(2, 4, false), r(2, 3, true, '7'), r(2, 3, true, '7'), r(2, 3, true, '7'),
    ])!;
    expect(s.starts).toEqual([{ set: 1, setterPosition: 1, serving: true }, { set: 2, setterPosition: 4, serving: false }]);
    expect(s.serveTurns).toBe(3);
    expect(s.servers).toEqual([{ number: '7', turns: 2, serves: 5 }, { number: '10', turns: 1, serves: 1 }]);
  });

  it('a new set opens a new turn even when the team served the last rally of the set before', () => {
    const s = matchSequenceOf([r(1, 2, true, '5'), r(2, 2, true, '5')])!;
    expect(s.serveTurns).toBe(2);
    expect(s.servers[0]).toEqual({ number: '5', turns: 2, serves: 2 });
  });

  it('finds the start again from the first rally where the setter is known, going back one position per rotation', () => {
    // receives first in an unknown rotation, wins the serve back (one rotation), then the setter is seen in P4: the start was P5
    const s = matchSequenceOf([r(1, null, false), r(1, null, true, '7'), r(1, 4, true, '7'), r(1, 4, false), r(1, 3, true, '9')])!;
    expect(s.starts[0]).toEqual({ set: 1, setterPosition: 5, serving: false });
    // from P1 back one rotation is P2; a team serving first does not rotate on its first serve
    expect(matchSequenceOf([r(1, null, true, '7'), r(1, null, false), r(1, 1, true, '7')])!.starts[0]!.setterPosition).toBe(2);
    expect(matchSequenceOf([r(1, null, true, '7'), r(1, 6, true, '7')])!.starts[0]!.setterPosition).toBe(6);
  });

  it('keeps an unknown setter position as null and does not invent servers', () => {
    const s = matchSequenceOf([r(1, null, true), r(1, null, false)])!;
    expect(s.starts[0]!.setterPosition).toBeNull();
    expect(s.serveTurns).toBe(1);
    expect(s.servers).toEqual([]);
  });
});

describe('sanitizeSequence', () => {
  it('keeps a valid sequence and drops a damaged one', () => {
    const s = matchSequenceOf([r(1, 1, true, '7'), r(1, 1, false)])!;
    expect(sanitizeSequence(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(sanitizeSequence({ ...s, version: 2 })).toBeUndefined();
    expect(sanitizeSequence({ ...s, servers: [{ number: '7', turns: 3, serves: 1 }] })).toBeUndefined();
    expect(sanitizeSequence({ ...s, starts: [{ set: 1, setterPosition: 9, serving: true }] })).toBeUndefined();
    expect(sanitizeSequence(undefined)).toBeUndefined();
  });
});
