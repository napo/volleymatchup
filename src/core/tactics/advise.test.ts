// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { advise } from './advise';
import type { Intent } from './types';

const structure = (id: string, mine: 'ATT2' | 'ATT3', theirs: 'ATT2' | 'ATT3', extra: Partial<Intent> = {}): Intent => (
  { id, kind: 'structure', preference: 'want', priority: 1, mandatory: false, scope: { kind: 'all' }, note: '', mine, theirs, ...extra } as Intent);
const ctx = { own: null, opp: null };

describe('advise', () => {
  it('proposes nothing when no request can be measured', () => {
    const a = advise([], ctx, 0);
    expect(a.best).toBeNull(); expect(a.bestServe).toBeNull(); expect(a.bestReceive).toBeNull();
    expect(a.ranking).toHaveLength(12);
  });
  it('puts the best start first, and gives the best one for serving and for receiving', () => {
    const a = advise([structure('s', 'ATT3', 'ATT2')], ctx, 0);
    expect(a.best).not.toBeNull();
    expect(a.ranking[0]).toBe(a.best);
    expect(a.bestServe!.aServesFirst).toBe(true);
    expect(a.bestReceive!.aServesFirst).toBe(false);
    for (let i = 1; i < a.ranking.length; i += 1) expect((a.ranking[i - 1]!.score ?? -1) >= (a.ranking[i]!.score ?? -1) || a.ranking[i - 1]!.allowed !== a.ranking[i]!.allowed).toBe(true);
    expect(a.tiedWithBest).toBeGreaterThanOrEqual(1);
  });
  it('only proposes the starts where the opponent starts by serving when it is known', () => {
    const a = advise([structure('s', 'ATT3', 'ATT2')], ctx, 0, undefined, 'opp');
    expect(a.ranking).toHaveLength(6);
    expect(a.ranking.every((c) => !c.aServesFirst)).toBe(true);
    expect(a.bestServe).toBeNull(); expect(a.bestReceive).not.toBeNull();
  });
  it('keeps the starts that break a must below the ones that meet it', () => {
    const a = advise([structure('m', 'ATT3', 'ATT2', { mandatory: true })], ctx, 2);
    const firstNotAllowed = a.ranking.findIndex((c) => !c.allowed);
    if (firstNotAllowed >= 0) expect(a.ranking.slice(firstNotAllowed).every((c) => !c.allowed)).toBe(true);
    expect(a.best!.allowed).toBe(a.ranking.some((c) => c.allowed));
  });
});
