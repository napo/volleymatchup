// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The proposal of a start: given the requests of the coach and the start the opponent is expected to
// use, the alternatives of mine put in order (the ones that meet every must first, then by tactical
// index). It only orders what the requests measure: it does not decide for the coach.

import type { RotationIndex } from '../rotation/types';
import { buildCandidates } from './evaluate';
import type { Candidate, TacticsContext } from './evaluate';
import { DEFAULT_WEIGHTS } from './types';
import type { Intent, Weights } from './types';

export interface Advice {
  /** All the alternatives (my start x who serves first), best first. */
  ranking: Candidate[];
  /** The best one, or null when no request can be measured (nothing to rank by). */
  best: Candidate | null;
  /** The best one when we serve first / when we receive first. */
  bestServe: Candidate | null;
  bestReceive: Candidate | null;
  /** How many alternatives are as good as the best one (same index, same musts met): the coach chooses among them. */
  tiedWithBest: number;
}

const byQuality = (a: Candidate, b: Candidate): number =>
  Number(b.allowed) - Number(a.allowed)
  || (b.score ?? -1) - (a.score ?? -1)
  || (b.worst ?? -1) - (a.worst ?? -1)
  // Same quality: a stable order (serving first, then the rotation).
  || Number(b.aServesFirst) - Number(a.aServesFirst) || a.ra0 - b.ra0;

/**
 * `oppStart` null: not known, every start of the opponent is considered.
 * `firstServe`: who serves first, when it is known ('opp': the opponent starts by serving, so we start by receiving); 'both' when it is not.
 */
export function advise(intents: readonly Intent[], ctx: TacticsContext, oppStart: RotationIndex | null, weights: Weights = DEFAULT_WEIGHTS, firstServe: 'own' | 'opp' | 'both' = 'both'): Advice {
  const ranking = buildCandidates(intents, ctx, { oppStart, firstServe }, weights).sort(byQuality);
  const measurable = ranking.some((c) => c.score !== null);
  const best = measurable ? ranking[0]! : null;
  const same = (c: Candidate): boolean => best !== null && c.allowed === best.allowed && c.score === best.score && c.worst === best.worst;
  return {
    ranking,
    best,
    bestServe: measurable ? ranking.find((c) => c.aServesFirst) ?? null : null,
    bestReceive: measurable ? ranking.find((c) => !c.aServesFirst) ?? null : null,
    tiedWithBest: best ? ranking.filter(same).length : 0,
  };
}
