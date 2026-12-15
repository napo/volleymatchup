// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { phasesOf } from '../clash/phases';
import { roleId, measureIntent, maxMatchupSeen } from './evaluate';
import type { Filter } from './evaluate';
import { analyzeMatchups } from './conflicts';
import type { Intent } from './types';

const ctx = { own: null, opp: null };
const both: Filter = { oppStart: null, firstServe: 'both' };
const base = { preference: 'want' as const, priority: 2 as const, mandatory: false, scope: { kind: 'all' as const }, note: '' };
const matchup = (id: string, mine: string, theirs: string[], extra: Record<string, unknown> = {}): Intent =>
  ({ id, ...base, kind: 'matchup', myPlayerId: roleId(mine as never), theirPlayerIds: theirs.map((r) => roleId(r as never)), ...extra }) as Intent;

describe('athlete against athlete requests together', () => {
  it('says nothing with fewer than two matchup requests', () => {
    expect(analyzeMatchups([matchup('a', 'setter', ['outside1'])], ctx, both)).toBeNull();
  });
  it('says that two of my athletes against the same opponent never happen in the same phase', () => {
    const a = analyzeMatchups([matchup('a', 'setter', ['outside1']), matchup('b', 'opposite', ['outside1'])], ctx, both)!;
    expect(a.exclusive).toEqual([['a', 'b']]);
  });
  it('does not call exclusive two requests that can hold in the same phase, and says when one includes the other', () => {
    const a = analyzeMatchups([matchup('a', 'setter', ['outside1']), matchup('b', 'setter', ['outside1', 'outside2'])], ctx, both)!;
    expect(a.exclusive).toEqual([]);
    expect(a.covers).toEqual([{ by: 'a', covered: 'b' }]);
  });
  it('is not satisfiable when "every phase" is asked against the same opponent for two of my athletes, and lists every start', () => {
    const always = { coverage: 'always' };
    const a = analyzeMatchups([matchup('a', 'setter', ['outside1'], always), matchup('b', 'opposite', ['outside1'], always)], ctx, both)!;
    expect(a.feasible).toBe(false);
    expect(a.options).toHaveLength(72);
    expect(a.options[0]!.total).toBeLessThanOrEqual(a.options[71]!.total);
    expect(a.options.every((o) => !o.allMet)).toBe(true);
  });
});

describe('"as many as possible"', () => {
  it('is met exactly where the matchup happens the most, and the maximum is geometry', () => {
    const m = maxMatchupSeen('setter', ['outside1'], 12);
    expect(m.serve + m.receive).toBeGreaterThan(0);
    const intent = matchup('a', 'setter', ['outside1'], { counts: { serve: 'max', receive: null } });
    let best = -1; let metAt = 0;
    for (const ra0 of [0, 1, 2, 3, 4, 5] as const) for (const rb0 of [0, 1, 2, 3, 4, 5] as const) {
      const r = measureIntent(intent, { ra0, rb0, aServesFirst: true }, phasesOf(ra0, rb0, true), ctx);
      if (r.met) metAt += 1;
      best = Math.max(best, r.fraction ?? 0);
    }
    expect(best).toBe(1);
    expect(metAt).toBeGreaterThan(0);
  });
});

describe('a serve request against a matchup request', () => {
  const serve = (id: string, role: string, extra: Record<string, unknown> = {}): Intent =>
    ({ id, ...base, kind: 'serve', side: 'own', playerId: roleId(role as never), otherRotations: [], ...extra }) as Intent;
  it('is read together with the matchups, and a broken must is shown', () => {
    const a = analyzeMatchups([serve('s', 'setter', { mandatory: true }), matchup('m', 'opposite', ['outside1'], { coverage: 'always' })], ctx, both)!;
    expect(a.serveIds).toEqual(['s']);
    expect(a.options).toHaveLength(72);
    expect(a.options[0]!.mustBroken.length).toBeLessThanOrEqual(a.options[71]!.mustBroken.length);
  });
});
