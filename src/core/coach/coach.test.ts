// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { infer, MIN_DECISIONS, newProfile, personalWeights, sanitizeHistory, sanitizeProfiles, type DecisionRecord, type ProposalSnapshot, type StartKey } from './coach';

const P = (ra0: number, aServesFirst: boolean, tactical: number | null, statWin: number | null, allowed = true): ProposalSnapshot =>
  ({ ra0: ra0 as ProposalSnapshot['ra0'], aServesFirst, tactical, statWin, shown: null, allowed });
const START = (ra0: number, aServesFirst: boolean): StartKey => ({ ra0: ra0 as StartKey['ra0'], aServesFirst });

let n = 0;
function decision(over: Partial<DecisionRecord> & { chosen: StartKey; proposals: ProposalSnapshot[] }): DecisionRecord {
  n++;
  return {
    id: `d${n}`, profileId: 'p', date: `2026-01-${String(n).padStart(2, '0')}T10:00:00.000Z`,
    ownTeamId: 'a', ownTeamName: 'A', oppTeamId: 'b', oppTeamName: 'B', ownLineupId: '', oppLineupId: '',
    intents: [], statsAvailable: { own: true, opp: true }, criterion: 'compromise', weights: { tactics: 1, stats: 1 },
    recommended: null, discarded: [], reason: '', used: null, outcome: 'unknown', engineVersion: { coach: 'coach/1', stats: 'x' },
    ...over,
  };
}
// Two starts: A is best for the requests, B is best for the data.
const TWO = [P(0, true, 90, 0.4), P(1, true, 40, 0.7)];
const profile = newProfile('p', 'Coach');

describe('inferred habits', () => {
  it('with no history there is nothing: no share, no reliability', () => {
    const i = infer([], profile);
    expect(i.decisions).toBe(0);
    expect(i.followsTactics).toEqual({ n: 0, share: null, reliability: 'none' });
    expect(personalWeights(profile, i)).toBeNull();
  });

  it('counts how often the chosen start was the best for the requests and for the data', () => {
    const h = [decision({ chosen: START(0, true), proposals: TWO }), decision({ chosen: START(0, true), proposals: TWO }), decision({ chosen: START(1, true), proposals: TWO })];
    const i = infer(h, profile);
    expect(i.followsTactics).toMatchObject({ n: 3, share: 2 / 3, reliability: 'ok' });
    expect(i.followsData).toMatchObject({ n: 3, share: 1 / 3 });
  });

  it('is "low" under the minimum number of cases, and only then it cannot weigh the personal order', () => {
    const h = [decision({ chosen: START(0, true), proposals: TWO })];
    const i = infer(h, profile);
    expect(i.followsTactics.reliability).toBe('low');
    expect(MIN_DECISIONS).toBeGreaterThan(1);
    expect(personalWeights(profile, i)).toBeNull();
  });

  it('ignores a criterion that did not tell the starts apart, or that is missing, instead of counting it', () => {
    const flat = [P(0, true, 50, null), P(1, true, 50, null)];
    const i = infer([decision({ chosen: START(0, true), proposals: flat })], profile);
    expect(i.followsTactics.n).toBe(0);
    expect(i.followsData.n).toBe(0);
  });

  it('compares among the starts that meet every must', () => {
    const musts = [P(0, true, 95, 0.4, false), P(1, true, 60, 0.5), P(2, true, 30, 0.6)];
    const i = infer([decision({ chosen: START(1, true), proposals: musts })], profile);
    expect(i.followsTactics.share).toBe(1); // 60 is the best among the allowed ones
  });

  it('counts "recommended = chosen" and "serving first" separately from the criteria', () => {
    const h = [
      decision({ chosen: START(1, true), recommended: START(0, true), proposals: [P(0, true, 1, 1), P(1, false, 1, 1), P(2, true, 1, 1)] }),
      decision({ chosen: START(0, false), recommended: START(0, false), proposals: [P(0, true, 1, 1), P(0, false, 1, 1)] }),
      decision({ chosen: START(0, true), proposals: [P(0, true, 1, 1)] }), // only one serving option: not counted
    ];
    const i = infer(h, profile);
    expect(i.followsRecommendation).toMatchObject({ n: 2, share: 0.5 });
    expect(i.startsServing).toMatchObject({ n: 2, share: 0.5 });
  });

  it('does not use the outcome and does not use other profiles', () => {
    const base = [1, 2, 3].map(() => decision({ chosen: START(0, true), proposals: TWO }));
    const won = base.map((d) => ({ ...d, outcome: 'won' as const }));
    const lost = base.map((d) => ({ ...d, outcome: 'lost' as const }));
    expect(infer(won, profile)).toEqual(infer(lost, profile));
    const other = base.map((d) => ({ ...d, profileId: 'someone-else' }));
    expect(infer(other, profile).decisions).toBe(0);
  });

  it('after a reset only the newer decisions count, and the history is untouched', () => {
    const h = [1, 2, 3].map(() => decision({ chosen: START(0, true), proposals: TWO }));
    const reset = { ...profile, learningFrom: '2026-01-01T00:00:00.000Z' };
    expect(h.length).toBe(3);
    expect(infer(h, { ...profile, learningFrom: '2999-01-01T00:00:00.000Z' }).decisions).toBe(0);
    expect(infer(h, reset).decisions).toBe(3);
  });
});

describe('personal weights', () => {
  const learned = (): ReturnType<typeof infer> => infer([1, 2, 3, 4].map(() => decision({ chosen: START(0, true), proposals: TWO })), profile);

  it('use the inferred habit when there are enough cases and say so', () => {
    const w = personalWeights(profile, learned())!;
    expect(w.source).toEqual({ tactics: 'inferred', stats: 'inferred' });
    expect(w.weights.tactics).toBe(1);
    expect(w.weights.stats).toBe(0);
    expect(w.basedOn).toBe(4);
  });

  it('what the coach declared wins over the correction, and the correction wins over the inferred value', () => {
    const corrected = { ...profile, overrides: { followsTactics: 0.25 } };
    expect(personalWeights(corrected, learned())!.source.tactics).toBe('corrected');
    expect(personalWeights(corrected, learned())!.weights.tactics).toBe(0.25);
    const declared = { ...corrected, declared: { tactics: 5, stats: 5 } };
    const w = personalWeights(declared, learned())!;
    expect(w.source).toEqual({ tactics: 'declared', stats: 'declared' });
    expect(w.weights).toEqual({ tactics: 1, stats: 1 });
  });

  it('declared weights work with no history at all', () => {
    const w = personalWeights({ ...profile, declared: { tactics: 2, stats: 4 } }, infer([], profile))!;
    expect(w.basedOn).toBe(0);
    expect(w.weights.tactics / w.weights.stats).toBeCloseTo(0.5);
  });

  it('are off when the coach turns the personalisation off', () => {
    expect(personalWeights({ ...profile, personalise: false, declared: { tactics: 5 } }, learned())).toBeNull();
  });

  it('a side without data does not get an invented value: it counts as equal weight', () => {
    const w = personalWeights({ ...profile, declared: { tactics: 5 } }, infer([], profile))!;
    expect(w.weights.stats).toBe(0.5);
    expect(w.weights.tactics).toBe(1);
  });
});

describe('what is read back from the device', () => {
  it('drops damaged records and keeps the good ones', () => {
    expect(sanitizeProfiles('x')).toEqual([]);
    expect(sanitizeHistory(null)).toEqual([]);
    const good = decision({ chosen: START(2, false), proposals: TWO });
    const out = sanitizeHistory([good, { id: 'x' }, { ...good, id: 'bad', chosen: { ra0: 9, aServesFirst: true } }, 5]);
    expect(out.map((d) => d.id)).toEqual([good.id]);
    expect(out[0]!.chosen).toEqual(START(2, false));
  });

  it('clamps out-of-range numbers and unknown outcomes', () => {
    const p = sanitizeProfiles([{ id: 'q', name: 'N', declared: { tactics: 99, stats: 3 }, overrides: { followsData: 2 } }]);
    expect(p[0]!.declared).toEqual({ stats: 3 });
    expect(p[0]!.overrides).toEqual({});
    const good = decision({ chosen: START(0, true), proposals: TWO });
    expect(sanitizeHistory([{ ...good, outcome: 'maybe' }])[0]!.outcome).toBe('unknown');
  });
});
