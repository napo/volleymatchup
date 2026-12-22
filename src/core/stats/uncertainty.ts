// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// How uncertain is a set win estimate? The rates of each rotation are drawn from the Beta distribution
// whose mean is exactly the shrunk rate the engine uses: Beta(avg * k + won, (1 - avg) * k + lost), with the
// same k and the same team average as profile.ts. Each draw gives a full set of rates for both teams; the
// set win probability of the starts is computed on each draw with the unchanged engine. The spread of the
// results shows how much the sample leaves open. Draws are shared between the starts compared, so the
// question "how often is A better than B" is answered on the same imagined worlds.
//
// Limits (also in docs/statistical-engine.md): the team average and the reference side-out rate are taken
// as fixed; rallies are independent; the model itself is not questioned. It is a measure of sampling
// uncertainty, not of every error. The random numbers are seeded: same data, same answer.

import { ROTATION_INDEXES, type RotationIndex } from '../rotation/types';
import { setWinProb, type EngineTeam } from './engine';
import { DEFAULT_REFERENCE_CP, DEFAULT_SHRINKAGE_K, type TeamStats } from './profile';

export type Rng = () => number;

/** mulberry32: small, fast, reproducible. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normal(rng: Rng): number {
  const u = Math.max(rng(), 1e-12), v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Gamma(shape, 1), Marsaglia and Tsang; shape < 1 by the usual boost. */
export function gamma(shape: number, rng: Rng): number {
  if (shape < 1) return gamma(shape + 1, rng) * Math.pow(Math.max(rng(), 1e-12), 1 / shape);
  const d = shape - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const x = normal(rng), v = Math.pow(1 + c * x, 3);
    if (v <= 0) continue;
    const u = rng();
    if (Math.log(Math.max(u, 1e-12)) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
  }
}

export function beta(a: number, b: number, rng: Rng): number {
  const x = gamma(a, rng), y = gamma(b, rng);
  return x + y > 0 ? x / (x + y) : a / (a + b);
}

/** One imagined set of rates for a team: every rotation's CP and BP drawn from its Beta. */
export function sampleTeam(t: TeamStats, rng: Rng, k = t.shrinkage ?? DEFAULT_SHRINKAGE_K): EngineTeam {
  const avCp = t.averageCp ?? DEFAULT_REFERENCE_CP, avBp = t.averageBp ?? 1 - DEFAULT_REFERENCE_CP;
  return {
    rot: t.rotations.map((r) => ({
      cp: beta(avCp * k + r.cp.won, (1 - avCp) * k + (r.cp.rallies - r.cp.won), rng),
      bp: beta(avBp * k + r.bp.won, (1 - avBp) * k + (r.bp.rallies - r.bp.won), rng),
    })),
  };
}

export interface StartSpec { ra0: RotationIndex; aServesFirst: boolean }

export interface Spread { mean: number; p10: number; p50: number; p90: number }

export interface UncertaintyResult {
  draws: number;
  /** Per start given, in the same order: the spread of its set win probability. */
  spreads: Spread[];
  /** For two starts: the share of draws where the first is better than the second. Null with one start. */
  firstBetter: number | null;
}

const quantile = (sorted: number[], q: number): number => {
  const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo);
};

/** Set win probability of each start over many imagined draws of the rates. At most two starts (the cost of one draw is high). */
export function setWinUncertainty(A: TeamStats, B: TeamStats, starts: StartSpec[], oppStart: RotationIndex | null, m: number, draws = 150, seed = 20260101, target = 25): UncertaintyResult {
  const rng = seededRng(seed);
  const opps = oppStart === null ? [...ROTATION_INDEXES] : [oppStart];
  const values: number[][] = starts.map(() => []);
  for (let d = 0; d < draws; d += 1) {
    const ea = sampleTeam(A, rng), eb = sampleTeam(B, rng);
    starts.forEach((s, i) => {
      const w = opps.map((rb0) => setWinProb(ea, eb, s.ra0, rb0, s.aServesFirst, m, target));
      values[i]!.push(w.reduce((a, b) => a + b, 0) / w.length);
    });
  }
  const spreads = values.map((v) => {
    const sorted = [...v].sort((a, b) => a - b);
    return { mean: v.reduce((a, b) => a + b, 0) / v.length, p10: quantile(sorted, 0.1), p50: quantile(sorted, 0.5), p90: quantile(sorted, 0.9) };
  });
  const firstBetter = values.length === 2 ? values[0]!.filter((x, i) => x > values[1]![i]!).length / draws : null;
  return { draws, spreads, firstBetter };
}

export { ROTATION_INDEXES };
