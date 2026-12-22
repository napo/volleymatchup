// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Statistical profile of a team from rally counts, and the evaluation of the starts.
// Rates and shrinkage follow OpenVolleyScout (profile.ts: shrunkRate, reliabilityOf); the model of a
// rally and of a set is engine.ts. Everything here is an ESTIMATE from counts, with its sample size:
// it is not a measure of individual efficiency and it is not a certainty.

import { phaseSequence } from '../clash/phases';
import { ROTATION_INDEXES, rotationIndexFromSetterPosition, type RotationIndex } from '../rotation/types';
import { pRally, setWinProb, simulateSet, type EngineTeam } from './engine';
import type { MatchupRotationsData, RallyCount } from './exchange';

export type Reliability = 'low' | 'medium' | 'high';

export const STATS_ENGINE_VERSION = 'ovs-9afb5997/1';
export const DEFAULT_SHRINKAGE_K = 10;

/** How cautious the reading of few rallies is: the k of the shrinkage, chosen by the coach. Medium is the default. */
export type Prudence = 'low' | 'medium' | 'high';
export const PRUDENCE_K: Record<Prudence, number> = { low: 5, medium: DEFAULT_SHRINKAGE_K, high: 20 };
export const RELIABILITY = { mediumFrom: 8, highFrom: 20 } as const;
export const DEFAULT_REFERENCE_CP = 0.6;

/** adj = (wins + k * average) / (rallies + k). With no rallies the value is the average (OVS). */
export function shrunkRate(wins: number, rallies: number, average: number, k: number): number {
  const weight = Math.max(0, k);
  const denominator = rallies + weight;
  return denominator > 0 ? (wins + weight * average) / denominator : average;
}

export function reliabilityOf(rallies: number): Reliability {
  if (rallies >= RELIABILITY.highFrom) return 'high';
  if (rallies >= RELIABILITY.mediumFrom) return 'medium';
  return 'low';
}

export interface RotationStat {
  rotation: RotationIndex;
  cp: RallyCount;
  bp: RallyCount;
  /** Raw observed rates, null with no rallies. */
  rawCp: number | null;
  rawBp: number | null;
  /** Rates used by the engine: shrunk towards the team average. */
  adjCp: number;
  adjBp: number;
  reliabilityCp: Reliability;
  reliabilityBp: Reliability;
}

export interface TeamStats {
  name: string;
  source: string;
  /** Team averages over all rotations (null when there are no rallies of that kind). */
  averageCp: number | null;
  averageBp: number | null;
  rotations: RotationStat[];
  totalCpRallies: number;
  totalBpRallies: number;
  /** The shrinkage k these rates were built with (the prudence). */
  shrinkage: number;
}

const rate = (c: RallyCount): number | null => (c.rallies > 0 ? c.won / c.rallies : null);

export function teamStatsFromData(data: MatchupRotationsData, k = DEFAULT_SHRINKAGE_K): TeamStats {
  const byRot = new Map<RotationIndex, { cp: RallyCount; bp: RallyCount }>();
  for (const r of data.rotations) {
    const idx = rotationIndexFromSetterPosition(r.setterPosition);
    if (idx !== null) byRot.set(idx, { cp: { rallies: r.cp.rallies, won: r.cp.won }, bp: { rallies: r.bp.rallies, won: r.bp.won } });
  }
  const sum = (key: 'cp' | 'bp') => ROTATION_INDEXES.reduce((a, i) => ({ rallies: a.rallies + (byRot.get(i)?.[key].rallies ?? 0), won: a.won + (byRot.get(i)?.[key].won ?? 0) }), { rallies: 0, won: 0 });
  const tcp = sum('cp');
  const tbp = sum('bp');
  const averageCp = rate(tcp);
  const averageBp = rate(tbp);
  // With no rallies of a kind the engine falls back to the neutral reference (0.6 / 0.4): stated, never presented as data.
  const avCp = averageCp ?? DEFAULT_REFERENCE_CP;
  const avBp = averageBp ?? 1 - DEFAULT_REFERENCE_CP;
  const rotations = ROTATION_INDEXES.map((i): RotationStat => {
    const e = byRot.get(i) ?? { cp: { rallies: 0, won: 0 }, bp: { rallies: 0, won: 0 } };
    return {
      rotation: i, cp: e.cp, bp: e.bp, rawCp: rate(e.cp), rawBp: rate(e.bp),
      adjCp: shrunkRate(e.cp.won, e.cp.rallies, avCp, k), adjBp: shrunkRate(e.bp.won, e.bp.rallies, avBp, k),
      reliabilityCp: reliabilityOf(e.cp.rallies), reliabilityBp: reliabilityOf(e.bp.rallies),
    };
  });
  return { name: data.team.name, source: data.source.app, averageCp, averageBp, rotations, totalCpRallies: tcp.rallies, totalBpRallies: tbp.rallies, shrinkage: k };
}

export const engineTeamOf = (t: TeamStats): EngineTeam => ({ rot: t.rotations.map((r) => ({ cp: r.adjCp, bp: r.adjBp })) });

/** m: the reference side-out rate of the context, the pooled raw CP of the teams given; the neutral reference when none. */
export function referenceCpOf(...teams: TeamStats[]): number {
  let won = 0, rallies = 0;
  for (const t of teams) for (const r of t.rotations) { won += r.cp.won; rallies += r.cp.rallies; }
  return rallies > 0 ? won / rallies : DEFAULT_REFERENCE_CP;
}

/** True when the team has enough rallies to say anything: at least some side-out and some serving rallies. */
export const hasStats = (t: TeamStats | null | undefined): t is TeamStats => !!t && t.totalCpRallies > 0 && t.totalBpRallies > 0;

export interface StartEstimate {
  ra0: RotationIndex;
  rb0: RotationIndex;
  aServesFirst: boolean;
  /** P(A wins the set) and the expected rallies: estimates under the model, not certainties. */
  setWin: number;
  expectedRallies: number;
  /** Lowest reliability among the rotations of both teams (the conservative reading of the sample). */
  reliability: Reliability;
  /** Rallies behind the weakest of the 12 phases visited. */
  minRallies: number;
}

const rank: Record<Reliability, number> = { low: 0, medium: 1, high: 2 };

export function estimateStart(A: TeamStats, B: TeamStats, ra0: RotationIndex, rb0: RotationIndex, aServesFirst: boolean, m: number, target = 25): StartEstimate {
  const ea = engineTeamOf(A), eb = engineTeamOf(B);
  const sim = simulateSet(ea, eb, ra0, rb0, aServesFirst, m, target);
  let reliability: Reliability = 'high';
  let minRallies = Infinity;
  sim.visits.forEach((byB, ra) => byB.forEach((cell, rb) => cell.forEach((v, s) => {
    if (v < 1e-9) return;
    const a = A.rotations[ra]!, b = B.rotations[rb]!;
    const aServes = s === 1;
    const na = aServes ? a.bp.rallies : a.cp.rallies, nb = aServes ? b.cp.rallies : b.bp.rallies;
    minRallies = Math.min(minRallies, na, nb);
    for (const r of [aServes ? a.reliabilityBp : a.reliabilityCp, aServes ? b.reliabilityCp : b.reliabilityBp]) if (rank[r] < rank[reliability]) reliability = r;
  })));
  return { ra0, rb0, aServesFirst, setWin: sim.winProbA, expectedRallies: sim.expectedRallies, reliability, minRallies: Number.isFinite(minRallies) ? minRallies : 0 };
}

/** Expected visits of each of the 12 phases of a start (index 0..11 as in phaseSequence), from the same model. An exposure to a situation, not a number of attacks. */
export function phaseVisits(A: TeamStats, B: TeamStats, ra0: RotationIndex, rb0: RotationIndex, aServesFirst: boolean, m: number, target = 25): number[] {
  const sim = simulateSet(engineTeamOf(A), engineTeamOf(B), ra0, rb0, aServesFirst, m, target);
  return phaseSequence(ra0, rb0, aServesFirst).map((st) => sim.visits[st.ra]![st.rb]![st.aServes ? 1 : 0]!);
}

/** All the starts of A (12) against the opponent start given, or against each of the 6 when unknown (then the mean is taken). */
export interface StartRow {
  ra0: RotationIndex;
  aServesFirst: boolean;
  /** Mean over the opponent starts considered. */
  setWin: number;
  worst: number;
  best: number;
  reliability: Reliability;
  minRallies: number;
}

export function estimateStarts(A: TeamStats, B: TeamStats, oppStart: RotationIndex | null, aServesFirst: boolean | 'both' = 'both', target = 25): StartRow[] {
  const m = referenceCpOf(A, B);
  const opps = oppStart === null ? [...ROTATION_INDEXES] : [oppStart];
  const serves = aServesFirst === 'both' ? [true, false] : [aServesFirst];
  const rows: StartRow[] = [];
  for (const ra0 of ROTATION_INDEXES) for (const first of serves) {
    const est = opps.map((rb0) => estimateStart(A, B, ra0, rb0, first, m, target));
    const wins = est.map((e) => e.setWin);
    const worstRel = est.reduce<Reliability>((r, e) => (rank[e.reliability] < rank[r] ? e.reliability : r), 'high');
    rows.push({ ra0, aServesFirst: first, setWin: wins.reduce((a, b) => a + b, 0) / wins.length, worst: Math.min(...wins), best: Math.max(...wins), reliability: worstRel, minRallies: Math.min(...est.map((e) => e.minRallies)) });
  }
  return rows;
}

export { setWinProb };

/** How far a phase must be from the reference of the match (in rally win share) to count as an advantage or a disadvantage. */
export const EDGE_THRESHOLD = 0.05;
/** From here on it is a strong advantage or disadvantage: only with enough data (a phase with little data stops at + or -). */
export const EDGE_STRONG = 0.1;
/** Five steps, best first: an odd number keeps "even" in the middle. */
export const EDGE_TONES = ['strongAdvantage', 'advantage', 'even', 'disadvantage', 'strongDisadvantage'] as const;
export type EdgeTone = (typeof EDGE_TONES)[number];
/** The sign that always goes with the colour of a step. */
export const EDGE_SIGN: Record<EdgeTone, string> = { strongAdvantage: '++', advantage: '+', even: '=', disadvantage: '-', strongDisadvantage: '--' };

/** The step of a difference from the reference of the match. */
export function edgeTone(d: number, lowData: boolean, threshold = EDGE_THRESHOLD, strong = EDGE_STRONG): EdgeTone {
  if (d >= threshold) return d >= strong && !lowData ? 'strongAdvantage' : 'advantage';
  if (d <= -threshold) return d <= -strong && !lowData ? 'strongDisadvantage' : 'disadvantage';
  return 'even';
}

/** One of the 12 phases of a start read from the data: an estimate under the model, not an observed rate. */
export interface PhaseEdge {
  /** Estimated share of rallies A wins in this phase. */
  pA: number;
  /** What a team wins in this phase on average in the match: the reference CP when A receives, 1 - CP when A serves. */
  reference: number;
  tone: EdgeTone;
  /** Fewest rallies behind the two rates used: with fewer than the medium reliability the phase is flagged. */
  minRallies: number;
  lowData: boolean;
}

/** The 12 phases of a start (index 0..11 as in phaseSequence), each on the five steps from strong advantage to strong disadvantage for A. */
export function phaseEdges(A: TeamStats, B: TeamStats, start: { ra0: RotationIndex; rb0: RotationIndex; aServesFirst: boolean }, threshold = EDGE_THRESHOLD): PhaseEdge[] {
  const m = referenceCpOf(A, B);
  const ea = engineTeamOf(A), eb = engineTeamOf(B);
  return phaseSequence(start.ra0, start.rb0, start.aServesFirst).map((st) => {
    const pA = pRally(ea, eb, st.ra, st.rb, st.aServes, m);
    const reference = st.aServes ? 1 - m : m;
    const d = pA - reference;
    const a = A.rotations[st.ra]!, b = B.rotations[st.rb]!;
    const minRallies = Math.min(st.aServes ? a.bp.rallies : a.cp.rallies, st.aServes ? b.cp.rallies : b.bp.rallies);
    const lowData = reliabilityOf(minRallies) === 'low';
    return { pA, reference, tone: edgeTone(d, lowData, threshold), minRallies, lowData };
  });
}

/** How a rotation did in one situation, as observed in the matches loaded: its rate against the team average over all rotations. */
export interface RotationReading {
  /** Observed share of rallies won, null with no rallies. */
  rate: number | null;
  rallies: number;
  average: number | null;
  /** good / poor when the rate is at least EDGE_THRESHOLD above / below the team average, null with no rallies. */
  level: 'good' | 'average' | 'poor' | null;
  lowData: boolean;
}

/** The observed side-out (receiving) or break (serving) of a team in one rotation: the reasons behind the estimate of a phase. */
export function rotationReading(team: TeamStats, rotation: RotationIndex, serving: boolean): RotationReading {
  const r = team.rotations[rotation]!;
  const count = serving ? r.bp : r.cp;
  const rate = serving ? r.rawBp : r.rawCp;
  const average = serving ? team.averageBp : team.averageCp;
  // The level is read on the rate pulled toward the team average, as the engine does: 1 of 1 is not a strong rotation.
  const judged = rate === null || average === null ? rate : shrunkRate(count.won, count.rallies, average, team.shrinkage ?? DEFAULT_SHRINKAGE_K);
  const level = judged === null ? null : average === null ? 'average' : judged - average >= EDGE_THRESHOLD ? 'good' : average - judged >= EDGE_THRESHOLD ? 'poor' : 'average';
  return { rate, rallies: count.rallies, average, level, lowData: reliabilityOf(count.rallies) === 'low' };
}
