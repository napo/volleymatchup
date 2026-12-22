// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { allStarts, countClashes, phasesOf } from '../clash/phases';
import { netPairs } from '../court/netpairs';
import { ROTATING_ROLES, roleAtPosition } from '../roles';
import type { Role } from '../roles';
import { ROTATION_INDEXES } from '../rotation/types';
import { roleId, buildCandidates, checkCompatibility, evaluateStart, explainCandidate, matchupBreakdown, measureIntent, phaseSituations, readRequests, matchupCountOptions, maxMatchupSeen } from './evaluate';
import type { TacticsContext } from './evaluate';
import type { Intent } from './types';

const roleIds = (prefix: string): Partial<Record<Role, string>> => Object.fromEntries([...ROTATING_ROLES, 'libero'].map((r) => [r, `${prefix}-${r}`]));
const ctx: TacticsContext = { own: roleIds('m'), opp: roleIds('t') };
const base = { preference: 'want' as const, priority: 2 as const, mandatory: false, scope: { kind: 'all' as const }, note: '' };
let n = 0;
const mk = <T extends Partial<Intent>>(x: T): Intent => ({ id: `i${n += 1}`, ...base, ...x }) as Intent;
const phasesFor = (s: { ra0: 0 | 1 | 2 | 3 | 4 | 5; rb0: 0 | 1 | 2 | 3 | 4 | 5; aServesFirst: boolean }) => phasesOf(s.ra0, s.rb0, s.aServesFirst);

describe('measuring the intentions on the 72 starts', () => {
  it('a structure intention counts exactly the phases of that structural configuration', () => {
    const i = mk({ kind: 'structure', mine: 'ATT3', theirs: 'ATT2' });
    for (const s of allStarts()) {
      expect(measureIntent(i, s, phasesFor(s), ctx).count).toBe(countClashes(phasesFor(s)).ATT3_ATT2);
    }
  });
  it('a matchup intention counts the phases where the two players meet at the net: every phase has three pairs, so all combinations add up to 36', () => {
    for (const s of allStarts().filter((_, k) => k % 7 === 0)) {
      let total = 0;
      for (const a of ROTATING_ROLES) for (const b of ROTATING_ROLES) total += measureIntent(mk({ kind: 'matchup', myPlayerId: `m-${a}`, theirPlayerIds: [`t-${b}`] }), s, phasesFor(s), ctx).count;
      expect(total).toBe(36);
    }
  });
  it('matches a hand count of the net pairs', () => {
    const s = { ra0: 0 as const, rb0: 0 as const, aServesFirst: true };
    const hand = phasesFor(s).filter((p) => netPairs(p.A.setterPosition, p.B.setterPosition).some((x) => x.a.role === 'outside1' && x.b.role === 'opposite')).length;
    expect(measureIntent(mk({ kind: 'matchup', myPlayerId: 'm-outside1', theirPlayerIds: ['t-opposite'] }), s, phasesFor(s), ctx).count).toBe(hand);
  });
  it('several opponents: the request holds when my athlete faces any of them, and the breakdown adds up to the same phases', () => {
    for (const s of allStarts().filter((_, k) => k % 5 === 0)) {
      const ph = phasesFor(s);
      const two = mk({ kind: 'matchup', myPlayerId: 'm-outside1', theirPlayerIds: ['t-opposite', 't-middle1'] });
      const together = measureIntent(two, s, ph, ctx);
      const parts = matchupBreakdown(two, ph, ctx)!;
      expect(parts.map((x) => x.playerId)).toEqual(['t-opposite', 't-middle1']);
      // two different athletes of the same team never stand in front of mine in the same phase: the counts add up
      expect(parts.reduce((acc, x) => acc + x.holds.length, 0)).toBe(together.count);
      expect([...parts.flatMap((x) => x.holds)].sort((x, y) => x - y)).toEqual(together.holds);
      for (const x of parts) expect(x.holds).toEqual(measureIntent(mk({ kind: 'matchup', myPlayerId: 'm-outside1', theirPlayerIds: [x.playerId] }), s, ph, ctx).holds);
    }
  });
  it('an athlete of mine faces all six of theirs over the cycle only through the pairs of the net: 12 phases, 3 pairs each', () => {
    const s = { ra0: 0 as const, rb0: 0 as const, aServesFirst: true };
    const all = ROTATING_ROLES.map((r) => `t-${r}`);
    const total = ROTATING_ROLES.reduce((acc, a) => acc + measureIntent(mk({ kind: 'matchup', myPlayerId: `m-${a}`, theirPlayerIds: all }), s, phasesFor(s), ctx).count, 0);
    expect(total).toBe(36);
  });
  it('the phases of a start list the requests whose situation happens there, from the same measure', () => {
    for (const s of allStarts().filter((_, k) => k % 9 === 0)) {
      const want = mk({ kind: 'structure', mine: 'ATT3', theirs: 'ATT2' });
      const avoid = mk({ kind: 'structure', mine: 'ATT2', theirs: null, preference: 'avoid' });
      const ph = phasesFor(s);
      const marks = phaseSituations([want, avoid], s, ctx);
      expect(marks).toHaveLength(12);
      expect(marks.filter((m) => m.want.includes(want.id)).map((m) => m.index)).toEqual(measureIntent(want, s, ph, ctx).holds);
      expect(marks.filter((m) => m.avoid.includes(avoid.id)).map((m) => m.index)).toEqual(ph.filter((p) => p.A.structure === 'ATT2').map((p) => p.index));
      // a request is on one side only
      for (const m of marks) { expect(m.want).not.toContain(avoid.id); expect(m.avoid).not.toContain(want.id); }
    }
  });
  it('reading the requests gives the same numbers as measuring them one by one', () => {
    const s = { ra0: 2 as const, rb0: 4 as const, aServesFirst: false };
    const list = [mk({ kind: 'matchup', myPlayerId: 'm-outside1', theirPlayerIds: ['t-opposite', 't-middle2'] }), mk({ kind: 'structure', mine: 'ATT2', theirs: null })];
    const read = readRequests(list, s, ctx);
    expect(read).toHaveLength(2);
    list.forEach((intent, n) => expect(read[n]!.result).toEqual(measureIntent(intent, s, phasesFor(s), ctx)));
    expect(read[0]!.parts).toHaveLength(2);
    expect(read[1]!.parts).toBeNull();
  });
  it('a request that cannot be measured, and a request about the start, mark no phase', () => {
    const s = { ra0: 0 as const, rb0: 0 as const, aServesFirst: true };
    const open = mk({ kind: 'matchup', myPlayerId: 'm-outside1', theirPlayerIds: ['t-opposite'] });
    const start = mk({ kind: 'start', myPositions: [1], firstServe: null });
    const marks = phaseSituations([open, start], s, { own: ctx.own, opp: null });
    expect(marks.every((m) => m.want.length === 0 && m.avoid.length === 0)).toBe(true);
  });
  it('every service phase has one server: the six players serve a total of 6 times per cycle', () => {
    for (const s of allStarts().filter((_, k) => k % 5 === 0)) {
      const ph = phasesFor(s);
      const own = ROTATING_ROLES.reduce((acc, r) => acc + measureIntent(mk({ kind: 'serve', side: 'own', playerId: `m-${r}`, otherRotations: [] }), s, ph, ctx).count, 0);
      const opp = ROTATING_ROLES.reduce((acc, r) => acc + measureIntent(mk({ kind: 'serve', side: 'opp', playerId: `t-${r}`, otherRotations: [] }), s, ph, ctx).count, 0);
      expect([own, opp]).toEqual([6, 6]);
    }
  });
  it('my server against a given rotation of theirs: only the phases where they are in that rotation count', () => {
    const s = { ra0: 0 as const, rb0: 0 as const, aServesFirst: true };
    const ph = phasesFor(s);
    const all = measureIntent(mk({ kind: 'serve', side: 'own', playerId: 'm-setter', otherRotations: [] }), s, ph, ctx);
    const some = measureIntent(mk({ kind: 'serve', side: 'own', playerId: 'm-setter', otherRotations: [4] }), s, ph, ctx);
    expect(some.count).toBeLessThanOrEqual(all.count);
    for (const idx of some.holds) expect(ph[idx]!.B.setterPosition).toBe(4);
  });
  it('a scope on the first phases only looks at them', () => {
    const s = { ra0: 0 as const, rb0: 0 as const, aServesFirst: true };
    const r = measureIntent(mk({ kind: 'structure', mine: 'ATT3', theirs: null, scope: { kind: 'first', phases: 4 } }), s, phasesFor(s), ctx);
    expect(r.scoped).toBe(4);
    expect(Math.max(...r.holds, 0)).toBeLessThan(4);
  });
  it('a start intention holds for the right setter position and first serve', () => {
    const i = mk({ kind: 'start', myPositions: [1], firstServe: 'own' });
    for (const s of allStarts()) expect(measureIntent(i, s, phasesFor(s), ctx).met).toBe(s.ra0 === 0 && s.aServesFirst);
  });
  it('avoid is the opposite of want: the fractions add up to 1', () => {
    for (const s of allStarts().filter((_, k) => k % 9 === 0)) {
      const w = measureIntent(mk({ kind: 'structure', mine: 'ATT3', theirs: null }), s, phasesFor(s), ctx);
      const a = measureIntent(mk({ kind: 'structure', mine: 'ATT3', theirs: null, preference: 'avoid' }), s, phasesFor(s), ctx);
      expect((w.fraction ?? 0) + (a.fraction ?? 0)).toBeCloseTo(1);
    }
  });
  it('a request by role needs no lineup, and means the same as the athlete who plays that role', () => {
    const s = { ra0: 1 as const, rb0: 3 as const, aServesFirst: true };
    const none = { own: null, opp: null };
    const byRole = mk({ kind: 'matchup', myPlayerId: roleId('outside1'), theirPlayerIds: [roleId('opposite'), roleId('middle2')] });
    const byAthlete = mk({ kind: 'matchup', myPlayerId: 'm-outside1', theirPlayerIds: ['t-opposite', 't-middle2'] });
    const a = measureIntent(byRole, s, phasesFor(s), none);
    expect(a.resolved).toBe(true);
    expect(a).toMatchObject({ holds: measureIntent(byAthlete, s, phasesFor(s), ctx).holds });
    expect(matchupBreakdown(byRole, phasesFor(s), none)).toHaveLength(2);
    // the libero and an unknown role are not roles of the net
    expect(measureIntent(mk({ kind: 'matchup', myPlayerId: 'role:libero', theirPlayerIds: [roleId('opposite')] }), s, phasesFor(s), none).resolved).toBe(false);
    expect(measureIntent(mk({ kind: 'serve', side: 'own', playerId: roleId('setter'), otherRotations: [] }), s, phasesFor(s), none)).toMatchObject({ resolved: true, count: 1 });
  });
});

describe('missing data', () => {
  const s = { ra0: 0 as const, rb0: 0 as const, aServesFirst: true };
  it('says why an intention cannot be measured, and it takes no part in the index', () => {
    const noOpp = measureIntent(mk({ kind: 'matchup', myPlayerId: 'm-outside1', theirPlayerIds: ['t-opposite'] }), s, phasesFor(s), { own: ctx.own, opp: null });
    expect(noOpp).toMatchObject({ resolved: false, reason: 'oppLineupMissing', met: null, fraction: null });
    expect(measureIntent(mk({ kind: 'serve', side: 'own', playerId: 'm-libero', otherRotations: [] }), s, phasesFor(s), ctx).reason).toBe('playerIsLibero');
    expect(measureIntent(mk({ kind: 'serve', side: 'own', playerId: 'nobody', otherRotations: [] }), s, phasesFor(s), ctx).reason).toBe('playerNotInLineup');
    expect(measureIntent(mk({ kind: 'matchup', myPlayerId: 'm-outside1', theirPlayerIds: [] }), s, phasesFor(s), ctx).reason).toBe('noPlayerGiven');
    expect(measureIntent(mk({ kind: 'matchup', myPlayerId: 'm-outside1', theirPlayerIds: ['t-opposite', 'nobody'] }), s, phasesFor(s), ctx).reason).toBe('playerNotInLineup');
  });
  it('works with no intention and with no lineup at all: structure and start intentions need none', () => {
    expect(evaluateStart(s, [], { own: null, opp: null })).toMatchObject({ score: null, allowed: true });
    const e = evaluateStart(s, [mk({ kind: 'structure', mine: 'ATT3', theirs: null })], { own: null, opp: null });
    expect(e.score).not.toBeNull();
  });
  it('an intention that cannot be measured does not make a start fail a must', () => {
    const e = evaluateStart(s, [mk({ kind: 'matchup', myPlayerId: 'x', theirPlayerIds: ['y'], mandatory: true })], { own: null, opp: null });
    expect(e.allowed).toBe(true);
    expect(e.items[0]!.resolved).toBe(false);
  });
});

describe('alternatives', () => {
  const intents = [mk({ kind: 'structure', mine: 'ATT3', theirs: 'ATT2', priority: 1 }), mk({ kind: 'matchup', myPlayerId: 'm-outside1', theirPlayerIds: ['t-opposite'], priority: 3 })];
  it('with the opponent start unknown the six starts of the opponent are all considered', () => {
    const c = buildCandidates(intents, ctx, { oppStart: null, firstServe: 'both' });
    expect(c).toHaveLength(12);
    for (const x of c) { expect(x.evals).toHaveLength(6); expect(x.worst!).toBeLessThanOrEqual(x.score! + 1e-9); expect(x.best!).toBeGreaterThanOrEqual(x.score! - 1e-9); }
  });
  it('with the opponent start known only that one is looked at', () => {
    const c = buildCandidates(intents, ctx, { oppStart: 2, firstServe: 'own' });
    expect(c).toHaveLength(6);
    for (const x of c) expect(x.evals.map((e) => e.start.rb0)).toEqual([2]);
  });
  it('covers all the 72 starts when nothing is known', () => {
    const c = buildCandidates(intents, ctx, { oppStart: null, firstServe: 'both' });
    expect(new Set(c.flatMap((x) => x.evals.map((e) => `${e.start.ra0}${e.start.rb0}${e.start.aServesFirst}`))).size).toBe(72);
  });
  it('keeps the starts that do not meet a must in the table, marked, never dropped', () => {
    const musts = [mk({ kind: 'structure', mine: 'ATT3', theirs: 'ATT3', mandatory: true, scope: { kind: 'first', phases: 1 } })];
    const c = buildCandidates(musts, ctx, { oppStart: 0, firstServe: 'both' });
    expect(c).toHaveLength(12);
    expect(c.some((x) => !x.allowed)).toBe(true);
    expect(c.some((x) => x.allowed)).toBe(true);
  });
  it('marks the non-dominated alternatives: at least one, and none is beaten on every intention', () => {
    const c = buildCandidates(intents, ctx, { oppStart: null, firstServe: 'both' });
    const nd = c.filter((x) => x.nonDominated);
    expect(nd.length).toBeGreaterThan(0);
    for (const a of nd) for (const b of c) {
      const geq = a.fractions.every((f, k) => Math.round(b.fractions[k]! * 1000) >= Math.round(f! * 1000));
      const gt = a.fractions.some((f, k) => Math.round(b.fractions[k]! * 1000) > Math.round(f! * 1000));
      expect(geq && gt).toBe(false);
    }
  });
  it('the weights change the index but never whether an intention is met', () => {
    const a = buildCandidates(intents, ctx, { oppStart: 0, firstServe: 'own' }, { 1: 5, 2: 2, 3: 1 });
    const b = buildCandidates(intents, ctx, { oppStart: 0, firstServe: 'own' }, { 1: 1, 2: 2, 3: 5 });
    expect(a.map((x) => x.metIn)).toEqual(b.map((x) => x.metIn));
    expect(a.map((x) => x.score)).not.toEqual(b.map((x) => x.score));
  });
  it('explains an alternative: what it meets, what it does not, where another does better', () => {
    const c = buildCandidates(intents, ctx, { oppStart: 0, firstServe: 'both' });
    const worst = [...c].sort((x, y) => (x.score ?? 0) - (y.score ?? 0))[0]!;
    const e = explainCandidate(worst, c, intents);
    expect(e.met.length + e.unmet.length + e.unresolved.length).toBe(intents.length);
    expect(e.neutral.length).toBeLessThan(intents.length);
    expect(e.worseFor.length).toBeGreaterThan(0);
    for (const w of e.worseFor) expect(w.gap).toBeGreaterThan(0);
  });
});

describe('compatibility', () => {
  it('reports opposite requests as incompatible, and musts that cannot all be met', () => {
    const first = { kind: 'first' as const, phases: 1 };
    const a = mk({ kind: 'structure', mine: 'ATT3', theirs: null, mandatory: true, scope: first });
    const b = mk({ kind: 'structure', mine: 'ATT3', theirs: null, preference: 'avoid', mandatory: true, scope: first });
    const r = checkCompatibility([a, b], ctx, { oppStart: null, firstServe: 'both' });
    expect(r.incompatiblePairs).toEqual([[a.id, b.id]]);
    expect(r.mandatoryConflict).toEqual([a.id, b.id]);
  });
  it('a structure intention over the whole cycle cannot tell the starts apart: it is neutral, and it is said', () => {
    const whole = mk({ kind: 'structure', mine: 'ATT3', theirs: null });
    const all = buildCandidates([whole], ctx, { oppStart: null, firstServe: 'both' });
    expect(explainCandidate(all[0]!, all, [whole]).neutral).toEqual([whole.id]);
    // and the opposite request is never met by any start
    const avoid = mk({ kind: 'structure', mine: 'ATT3', theirs: null, preference: 'avoid' });
    expect(checkCompatibility([avoid], ctx, { oppStart: null, firstServe: 'both' }).impossible).toEqual([avoid.id]);
  });
  it('reports a request that no start can meet', () => {
    const impossible = mk({ kind: 'start', myPositions: [1], firstServe: 'own', mandatory: false });
    const second = mk({ kind: 'start', myPositions: [2], firstServe: null });
    const r = checkCompatibility([impossible, second], ctx, { oppStart: null, firstServe: 'opp' });
    expect(r.impossible).toEqual([impossible.id]);
  });
  it('has no conflict when the requests fit together', () => {
    const r = checkCompatibility([mk({ kind: 'structure', mine: 'ATT3', theirs: null, mandatory: true }), mk({ kind: 'start', myPositions: [1], firstServe: 'own' })], ctx, { oppStart: null, firstServe: 'both' });
    expect(r.incompatiblePairs).toEqual([]);
    expect(r.mandatoryConflict).toEqual([]);
  });
});

it('uses the six rotations of the own team', () => { expect(ROTATION_INDEXES).toHaveLength(6); });

describe('weighting the phases by expected visits', () => {
  const s0 = { ra0: 0 as const, rb0: 0 as const, aServesFirst: true };
  const intent = mk({ kind: 'structure', mine: 'ATT3', theirs: 'ATT2' });
  const phases = phasesFor(s0);
  const hit = measureIntent(intent, s0, phases, ctx).holds;
  it('equal weights give exactly the unweighted share', () => {
    const r = measureIntent(intent, s0, phases, { ...ctx, phaseWeight: () => Array(12).fill(3) });
    expect(r.fraction).toBeCloseTo(hit.length / 12, 10);
  });
  it('puts more weight where the situation happens often: the share follows the visits', () => {
    const w = Array(12).fill(1); for (const i of hit) w[i] = 5;
    const r = measureIntent(intent, s0, phases, { ...ctx, phaseWeight: () => w });
    expect(r.weighted).toBe(true);
    expect(r.fraction).toBeCloseTo((hit.length * 5) / (hit.length * 5 + (12 - hit.length)), 10);
    expect(r.fraction!).toBeGreaterThan(hit.length / 12);
    expect(r.count).toBe(hit.length); // the raw count does not change
  });
  it('an avoid request is the complement of the weighted share', () => {
    const w = Array.from({ length: 12 }, (_, i) => i + 1);
    const want = measureIntent(intent, s0, phases, { ...ctx, phaseWeight: () => w }).fraction!;
    const avoid = measureIntent({ ...intent, preference: 'avoid' } as Intent, s0, phases, { ...ctx, phaseWeight: () => w }).fraction!;
    expect(want + avoid).toBeCloseTo(1, 10);
  });
  it('weights all zero in the scope, or none given, fall back to equal phases and say so by not marking it weighted', () => {
    const zero = measureIntent(intent, s0, phases, { ...ctx, phaseWeight: () => Array(12).fill(0) });
    expect(zero.weighted).toBeUndefined();
    expect(zero.fraction).toBeCloseTo(hit.length / 12, 10);
    expect(measureIntent(intent, s0, phases, { ...ctx, phaseWeight: () => null }).weighted).toBeUndefined();
  });
  it('a scope of the first phases only weighs those phases', () => {
    const first = mk({ kind: 'structure', mine: 'ATT3', theirs: 'ATT2', scope: { kind: 'first', phases: 4 } });
    const w = Array(12).fill(0); w[0] = 1; w[1] = 3;
    const r = measureIntent(first, s0, phases, { ...ctx, phaseWeight: () => w });
    const inScope = measureIntent(first, s0, phases, ctx).holds;
    expect(r.fraction).toBeCloseTo(inScope.reduce((a, i) => a + w[i]!, 0) / 4, 10);
  });
});


describe('"always" and the serve against a rotation', () => {
  const s0 = { ra0: 0 as const, rb0: 0 as const, aServesFirst: true };
  it('"always" is met only when the situation holds in every phase of the scope', () => {
    const some = mk({ kind: 'structure', mine: 'ATT3', theirs: null });
    const always = mk({ kind: 'structure', mine: 'ATT3', theirs: null, coverage: 'always' });
    const rs = measureIntent(some, s0, phasesFor(s0), ctx), ra = measureIntent(always, s0, phasesFor(s0), ctx);
    expect(rs.met).toBe(true);
    expect(ra.met).toBe(false); // ATT3 holds in 6 of 12 phases
    expect(ra.fraction).toBe(rs.fraction);
    // a scope of one phase: it holds there or it does not
    const one = mk({ kind: 'structure', mine: 'ATT3', theirs: null, coverage: 'always', scope: { kind: 'first', phases: 1 } });
    expect(measureIntent(one, s0, phasesFor(s0), ctx).met).toBe(true);
  });
  it('"at least N times" is met when the situation holds in N phases of the scope', () => {
    const at = (n: number) => measureIntent(mk({ kind: 'structure', mine: 'ATT3', theirs: null, atLeast: n }), s0, phasesFor(s0), ctx);
    expect(at(6).met).toBe(true); // ATT3 holds in 6 of 12 phases
    expect(at(6).fraction).toBe(1);
    expect(at(7).met).toBe(false);
    expect(at(12).fraction).toBeCloseTo(0.5);
  });
  it('"always" does not change an avoid request', () => {
    const avoid = mk({ kind: 'structure', mine: 'ATT3', theirs: null, preference: 'avoid', coverage: 'always' });
    expect(measureIntent(avoid, s0, phasesFor(s0), ctx).met).toBe(false);
  });
  it('"my #7 serves when their setter is in P3": counts the serving phases where he is in P1 and their setter is in P3', () => {
    for (const s of allStarts().filter((_, k) => k % 5 === 0)) {
      const i = mk({ kind: 'serve', side: 'own', playerId: 'm-opposite', otherRotations: [3] });
      const phases = phasesFor(s);
      const expected = phases.filter((p) => p.aServes && p.B.setterPosition === 3 && ROLE_AT_P1(p.A.setterPosition) === 'opposite').length;
      expect(measureIntent(i, s, phases, ctx).count).toBe(expected);
    }
  });
});
const ROLE_AT_P1 = (setterPosition: 1 | 2 | 3 | 4 | 5 | 6): Role => roleAtPosition(1, setterPosition);

describe('matchup with counts per kind of phase', () => {
  const mk = (counts: { serve: number | null; receive: number | null }, preference: 'want' | 'avoid' = 'want'): Intent => ({
    id: 'm', kind: 'matchup', preference, priority: 1, mandatory: false, scope: { kind: 'all' }, note: '', myPlayerId: 'role:setter', theirPlayerIds: ['role:setter'], counts,
  });
  const starts = ROTATION_INDEXES.flatMap((ra0) => ROTATION_INDEXES.flatMap((rb0) => [true, false].map((aServesFirst) => ({ ra0, rb0, aServesFirst }))));
  const seen = (start: (typeof starts)[number]): { serve: number; receive: number } => {
    const phases = phasesOf(start.ra0, start.rb0, start.aServesFirst);
    const r = measureIntent({ ...mk({ serve: null, receive: null }) } as Intent, start, phases, { own: null, opp: null });
    return { serve: phases.filter((p) => p.aServes && r.holds.includes(p.index)).length, receive: phases.filter((p) => !p.aServes && r.holds.includes(p.index)).length };
  };
  it('never meets a player more than 3 times in the 6 phases of a kind, nor 6 times in all, against one opponent', () => {
    for (const s of starts) { const c = seen(s); expect(c.serve).toBeLessThanOrEqual(3); expect(c.receive).toBeLessThanOrEqual(3); expect(c.serve + c.receive).toBeLessThanOrEqual(5); }
  });
  it('is met when the numbers match exactly, partly credited when close, and inverted for an avoid', () => {
    for (const s of starts) {
      const c = seen(s); const phases = phasesOf(s.ra0, s.rb0, s.aServesFirst); const ctx = { own: null, opp: null };
      const exact = measureIntent(mk({ serve: c.serve, receive: c.receive }), s, phases, ctx);
      expect(exact.met).toBe(true); expect(exact.fraction).toBe(1);
      expect(measureIntent(mk({ serve: c.serve, receive: c.receive }, 'avoid'), s, phases, ctx).met).toBe(false);
      const off = measureIntent(mk({ serve: c.serve + 1, receive: null }), s, phases, ctx);
      expect(off.met).toBe(false); expect(off.fraction).toBeCloseTo(1 - 1 / 3);
    }
  });
});

describe('the counts a matchup can really have', () => {
  it('lists every pair of front-row meetings some start gives, within the maximum', () => {
    const opts = matchupCountOptions('opposite', ['outside1'], 12);
    const max = maxMatchupSeen('opposite', ['outside1'], 12);
    expect(opts.length).toBeGreaterThan(1);
    for (const o of opts) {
      expect(o.receive).toBeLessThanOrEqual(max.receive);
      expect(o.serve).toBeLessThanOrEqual(max.serve);
    }
    // sorted by total, no doubles
    const totals = opts.map((o) => o.receive + o.serve);
    expect([...totals].sort((a, b) => a - b)).toEqual(totals);
    expect(new Set(opts.map((o) => `${o.receive}-${o.serve}`)).size).toBe(opts.length);
    // the first phase only: met there or not
    expect(matchupCountOptions('opposite', ['outside1'], 1).every((o) => o.receive + o.serve <= 1)).toBe(true);
  });
});

describe('a 4-2 team', () => {
  it('has two front-row attackers in every phase, and the structure requests read it', () => {
    const s = { ra0: 0 as const, rb0: 3 as const, aServesFirst: true };
    const phases = phasesOf(s.ra0, s.rb0, s.aServesFirst, { b: '4-2' });
    expect(phases.every((p) => p.B.structure === 'ATT2')).toBe(true);
    expect(phases.some((p) => p.A.structure === 'ATT3')).toBe(true);
    const theirAtt3 = mk({ kind: 'structure', mine: null, theirs: 'ATT3' });
    expect(measureIntent(theirAtt3, s, phasesFor(s), ctx).count).toBeGreaterThan(0);
    expect(evaluateStart(s, [theirAtt3], { ...ctx, oppSystem: '4-2' }).items[0]!.count).toBe(0);
  });
});
