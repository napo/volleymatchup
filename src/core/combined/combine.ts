// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Combined strategies: the tactical index (Phase 3, from the coach's requests) and the statistical
// estimate (Phase 4, set win probability from rally counts) side by side, plus two summaries that the
// coach can weigh: a compromise and a robust (worst-case) one. Nothing is decided here: every criterion is
// shown, ranked, and a start that misses a "must" stays at the bottom for every criterion.
//
// How the numbers are made comparable: each axis is rescaled to 0..1 over the starts under comparison
// (min-max). That says "how far, within these starts, from the worst to the best", not a probability:
// it is stated on screen. If an axis does not tell the starts apart, it counts as 0.5 for all of them.
// The two raw axes are never summed: a start's tactical index and its set win estimate stay separate
// columns, and the compromise is only a weighted mean of the rescaled values, with weights the coach sets.

import type { RotationIndex } from '../rotation/types';
import type { Reliability, StartRow } from '../stats/profile';
import type { Candidate } from '../tactics/evaluate';

export type Criterion = 'tactics' | 'stats' | 'compromise' | 'robust' | 'personal';
/** The criteria that always exist. 'personal' only exists when the coach's profile gives weights for it (Phase 5). */
export const CRITERIA: readonly Criterion[] = ['tactics', 'stats', 'compromise', 'robust'];

export interface CriteriaWeights { tactics: number; stats: number }
export const DEFAULT_CRITERIA_WEIGHTS: CriteriaWeights = { tactics: 1, stats: 1 };

export interface CombinedRow {
  ra0: RotationIndex;
  aServesFirst: boolean;
  /** Tactical index 0..100 (mean over the opponent starts considered), null with no measurable request. */
  tactical: number | null;
  tacticalWorst: number | null;
  /** Estimated set win probability 0..1 (mean), null with no data for both teams. */
  statWin: number | null;
  statWorst: number | null;
  reliability: Reliability | null;
  minRallies: number | null;
  allowed: boolean;
  mandatoryFailures: number;
  /** Values of the four criteria, 0..1 after the rescaling, null when an axis they need is missing. */
  values: Record<Criterion, number | null>;
  /** Pareto: nobody is better or equal on both axes and better on one. Null unless both axes exist. */
  nonDominated: boolean | null;
}

const key = (r: { ra0: number; aServesFirst: boolean }): string => `${r.ra0}-${r.aServesFirst}`;

/** Min-max over the finite values; all equal (or a single one) gives 0.5. */
function rescale(values: Array<number | null>): Array<number | null> {
  const present = values.filter((v): v is number => v !== null);
  if (present.length === 0) return values.map(() => null);
  const lo = Math.min(...present), hi = Math.max(...present);
  return values.map((v) => (v === null ? null : hi - lo < 1e-9 ? 0.5 : (v - lo) / (hi - lo)));
}

function weighted(parts: Array<[number | null, number]>): number | null {
  if (parts.some(([v]) => v === null)) return null;
  const total = parts.reduce((a, [, w]) => a + w, 0);
  if (total <= 0) return null;
  return parts.reduce((a, [v, w]) => a + (v as number) * w, 0) / total;
}

export function combine(candidates: readonly Candidate[], stats: readonly StartRow[] | null, weights: CriteriaWeights = DEFAULT_CRITERIA_WEIGHTS, hasIntents = true, personal: CriteriaWeights | null = null): CombinedRow[] {
  const statBy = new Map((stats ?? []).map((s) => [key(s), s]));
  const base = candidates.map((c) => {
    const s = statBy.get(key(c)) ?? null;
    return {
      ra0: c.ra0, aServesFirst: c.aServesFirst,
      tactical: hasIntents ? c.score : null, tacticalWorst: hasIntents ? c.worst : null,
      statWin: s ? s.setWin : null, statWorst: s ? s.worst : null,
      reliability: s ? s.reliability : null, minRallies: s ? s.minRallies : null,
      allowed: c.allowed, mandatoryFailures: c.mandatoryFailures,
    };
  });
  const tN = rescale(base.map((r) => r.tactical)), sN = rescale(base.map((r) => r.statWin));
  const tW = rescale(base.map((r) => r.tacticalWorst)), sW = rescale(base.map((r) => r.statWorst));
  const rows: CombinedRow[] = base.map((r, i) => ({
    ...r,
    values: {
      tactics: tN[i]!, stats: sN[i]!,
      compromise: weighted([[tN[i]!, weights.tactics], [sN[i]!, weights.stats]]),
      robust: weighted([[tW[i]!, weights.tactics], [sW[i]!, weights.stats]]),
      // A criterion the coach gave no weight to is not needed, so a 0 weight does not require its data.
      personal: personal ? weighted([[tN[i]!, personal.tactics], [sN[i]!, personal.stats]].filter(([, w]) => (w as number) > 0) as Array<[number | null, number]>) : null,
    },
    nonDominated: null,
  }));
  // Pareto on the raw axes, among the starts that meet every must (or among all when none does).
  if (rows.every((r) => r.tactical !== null && r.statWin !== null) && rows.length) {
    const pool = rows.some((r) => r.allowed) ? rows.filter((r) => r.allowed) : rows;
    const q = (x: number): number => Math.round(x * 1000);
    for (const r of pool) {
      r.nonDominated = !pool.some((o) => o !== r
        && q(o.tactical!) >= q(r.tactical!) && q(o.statWin!) >= q(r.statWin!)
        && (q(o.tactical!) > q(r.tactical!) || q(o.statWin!) > q(r.statWin!)));
    }
    for (const r of rows) if (r.nonDominated === null) r.nonDominated = false;
  }
  return rows;
}

/** Rows ordered by a criterion: those that meet every must first, then the value (high first), unknown last. */
export function sortBy(rows: readonly CombinedRow[], criterion: Criterion): CombinedRow[] {
  const v = (r: CombinedRow): number => r.values[criterion] ?? -1;
  return [...rows].sort((a, b) => Number(b.allowed) - Number(a.allowed) || v(b) - v(a) || (b.statWin ?? -1) - (a.statWin ?? -1) || (b.tactical ?? -1) - (a.tactical ?? -1) || a.ra0 - b.ra0 || Number(b.aServesFirst) - Number(a.aServesFirst));
}

export interface CriterionRank { criterion: Criterion; rank: number | null; of: number; value: number | null }

/** Where a start stands for each criterion (1 = first among those that meet every must). Ties share the rank. */
export function ranksOf(rows: readonly CombinedRow[], target: { ra0: number; aServesFirst: boolean }): CriterionRank[] {
  const pool = rows.some((r) => r.allowed) ? rows.filter((r) => r.allowed) : [...rows];
  const list: readonly Criterion[] = rows.some((r) => r.values.personal !== null) ? [...CRITERIA, 'personal'] : CRITERIA;
  return list.map((criterion) => {
    const me = rows.find((r) => key(r) === key(target));
    const value = me?.values[criterion] ?? null;
    if (value === null || !me || !pool.includes(me)) return { criterion, rank: null, of: pool.length, value };
    const better = pool.filter((o) => (o.values[criterion] ?? -1) > value + 1e-9).length;
    return { criterion, rank: better + 1, of: pool.length, value };
  });
}
