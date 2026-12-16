// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Coach profiles, the history of decisions and a simple, readable model of the coach's habits.
//
// What is kept apart on purpose:
//  - the START THE ENGINE RECOMMENDED and the one the coach CHOSE and the one actually USED;
//  - DECLARED preferences (what the coach says) and INFERRED ones (counted from past choices);
//  - what the coach prefers and how well the choice worked: the outcome of a set is stored but is
//    never used to learn, because a won set does not prove that the starting lineup was the best one.
//
// The model is frequencies only. For each past decision where the proposals differed, it checks
// whether the chosen start was the best one for the coach's requests, the best one for the data, and
// whether it was the one the engine recommended. A habit is reported only from MIN_DECISIONS cases.

import type { RotationIndex } from '../rotation/types';

export const COACH_ENGINE_VERSION = 'coach/1';
export const MIN_DECISIONS = 3;

export interface StartKey { ra0: RotationIndex; aServesFirst: boolean }

export interface ProposalSnapshot extends StartKey {
  /** Tactical index 0..100 from the coach's requests, null when none was measurable. */
  tactical: number | null;
  /** Estimated set win probability 0..1, null without data for both teams. */
  statWin: number | null;
  /** Value of the criterion that was on screen, 0..1 (rescaled among the starts compared). */
  shown: number | null;
  allowed: boolean;
}

export type Outcome = 'won' | 'lost' | 'unknown';

export interface DecisionRecord {
  id: string;
  profileId: string;
  /** ISO date-time. */
  date: string;
  ownTeamId: string; ownTeamName: string;
  oppTeamId: string; oppTeamName: string;
  ownLineupId: string; oppLineupId: string;
  /** Role sequence and playing system of the two lineups, as declared when the choice was made. Absent in older records. */
  sequences?: { own: string; opp: string };
  systems?: { own: string; opp: string };
  /** The requests as they were when the analysis was made (plain data, kept as written). */
  intents: unknown[];
  statsAvailable: { own: boolean; opp: boolean };
  criterion: string;
  weights: { tactics: number; stats: number };
  proposals: ProposalSnapshot[];
  recommended: StartKey | null;
  chosen: StartKey;
  /** The best other proposals under the criterion on screen, kept as the alternatives left aside. */
  discarded: StartKey[];
  reason: string;
  /** The start really played, if the coach entered it later; it can differ from the chosen one. */
  used: StartKey | null;
  outcome: Outcome;
  engineVersion: { coach: string; stats: string };
}

export interface DeclaredPrefs { tactics?: number; stats?: number }
export interface HabitOverrides { followsTactics?: number; followsData?: number }

export interface CoachProfile {
  id: string;
  name: string;
  /** Use the learned and declared preferences to propose a personal ordering. */
  personalise: boolean;
  declared: DeclaredPrefs;
  /** The coach's corrections of the inferred shares (0..1). */
  overrides: HabitOverrides;
  /** Decisions dated before this are not counted for learning ("reset the learning"). */
  learningFrom: string | null;
}

export const newProfile = (id: string, name: string): CoachProfile => ({ id, name, personalise: true, declared: {}, overrides: {}, learningFrom: null });

export const startKey = (s: StartKey): string => `${s.ra0}-${s.aServesFirst}`;
export const sameStart = (a: StartKey | null, b: StartKey | null): boolean => !!a && !!b && startKey(a) === startKey(b);

export type Reliability = 'none' | 'low' | 'ok';

export interface Habit { n: number; share: number | null; reliability: Reliability }
export interface InferredPrefs {
  /** Decisions counted (after the reset date). */
  decisions: number;
  followsTactics: Habit;
  followsData: Habit;
  followsRecommendation: Habit;
  startsServing: Habit;
}

const habit = (hits: number, n: number): Habit => ({ n, share: n === 0 ? null : hits / n, reliability: n === 0 ? 'none' : n < MIN_DECISIONS ? 'low' : 'ok' });

/** Best value among the proposals that meet every must; the chosen one counts as best if it ties. */
function chosenIsBest(d: DecisionRecord, pick: (p: ProposalSnapshot) => number | null): boolean | null {
  const pool = d.proposals.some((p) => p.allowed) ? d.proposals.filter((p) => p.allowed) : d.proposals;
  const values = pool.map(pick).filter((v): v is number => v !== null);
  if (values.length < 2) return null;
  const q = (x: number): number => Math.round(x * 1000);
  if (Math.min(...values.map(q)) === Math.max(...values.map(q))) return null; // the criterion did not tell the starts apart
  const mine = d.proposals.find((p) => startKey(p) === startKey(d.chosen));
  const v = mine ? pick(mine) : null;
  if (v === null) return null;
  return q(v) >= Math.max(...values.map(q));
}

export function infer(records: readonly DecisionRecord[], profile: CoachProfile): InferredPrefs {
  const mine = records.filter((r) => r.profileId === profile.id && (!profile.learningFrom || r.date >= profile.learningFrom));
  const count = (pick: (d: DecisionRecord) => boolean | null): Habit => {
    let n = 0, hits = 0;
    for (const d of mine) { const v = pick(d); if (v === null) continue; n++; if (v) hits++; }
    return habit(hits, n);
  };
  return {
    decisions: mine.length,
    followsTactics: count((d) => chosenIsBest(d, (p) => p.tactical)),
    followsData: count((d) => chosenIsBest(d, (p) => p.statWin)),
    followsRecommendation: count((d) => (d.recommended ? sameStart(d.recommended, d.chosen) : null)),
    startsServing: count((d) => {
      const kinds = new Set(d.proposals.map((p) => p.aServesFirst));
      return kinds.size < 2 ? null : d.chosen.aServesFirst;
    }),
  };
}

export type WeightSource = 'declared' | 'corrected' | 'inferred';

export interface PersonalWeights {
  weights: { tactics: number; stats: number };
  /** Where each weight comes from, to say it on screen. */
  source: { tactics: WeightSource; stats: WeightSource };
  /** Decisions behind the inferred part. */
  basedOn: number;
}

/**
 * Weights for the "personal" ordering, or null when there is nothing to personalise with.
 * Priority: what the coach declared, then the coach's correction of a habit, then the inferred habit
 * (only with enough decisions). The tactics and the data weights are shares in 0..1 (declared 0..5 is
 * rescaled), so they only say how much each criterion has counted for this coach.
 */
export function personalWeights(profile: CoachProfile, prefs: InferredPrefs): PersonalWeights | null {
  if (!profile.personalise) return null;
  const pick = (declared: number | undefined, corrected: number | undefined, h: Habit): { w: number; s: WeightSource } | null => {
    if (declared !== undefined) return { w: declared / 5, s: 'declared' };
    if (corrected !== undefined) return { w: corrected, s: 'corrected' };
    if (h.reliability === 'ok' && h.share !== null) return { w: h.share, s: 'inferred' };
    return null;
  };
  const t = pick(profile.declared.tactics, profile.overrides.followsTactics, prefs.followsTactics);
  const s = pick(profile.declared.stats, profile.overrides.followsData, prefs.followsData);
  if (!t && !s) return null;
  // One side known and the other not: the unknown one counts as the default weight (equal) so nothing is invented.
  const wt = t?.w ?? 0.5, ws = s?.w ?? 0.5;
  const both = wt + ws <= 0 ? { tactics: 1, stats: 1 } : { tactics: wt, stats: ws };
  return { weights: both, source: { tactics: t?.s ?? 'inferred', stats: s?.s ?? 'inferred' }, basedOn: Math.max(prefs.followsTactics.n, prefs.followsData.n) };
}

// ---- sanitising what is read back from the device ----

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const str = (x: unknown, max = 2000): string => (typeof x === 'string' ? x.slice(0, max) : '');
const num01 = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 1 ? x : undefined);
const num05 = (x: unknown): number | undefined => (typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= 5 ? x : undefined);
const rot = (x: unknown): RotationIndex | null => (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= 5 ? (x as RotationIndex) : null);

function sanitizeStart(x: unknown): StartKey | null {
  if (!isObj(x)) return null;
  const r = rot(x.ra0);
  return r === null || typeof x.aServesFirst !== 'boolean' ? null : { ra0: r, aServesFirst: x.aServesFirst };
}

export function sanitizeProfiles(raw: unknown): CoachProfile[] {
  if (!Array.isArray(raw)) return [];
  const out: CoachProfile[] = [];
  for (const p of raw) {
    if (!isObj(p) || typeof p.id !== 'string' || !p.id) continue;
    const declared: DeclaredPrefs = {}, overrides: HabitOverrides = {};
    if (isObj(p.declared)) { const a = num05(p.declared.tactics), b = num05(p.declared.stats); if (a !== undefined) declared.tactics = a; if (b !== undefined) declared.stats = b; }
    if (isObj(p.overrides)) { const a = num01(p.overrides.followsTactics), b = num01(p.overrides.followsData); if (a !== undefined) overrides.followsTactics = a; if (b !== undefined) overrides.followsData = b; }
    out.push({ id: p.id, name: str(p.name, 80) || p.id, personalise: p.personalise !== false, declared, overrides, learningFrom: typeof p.learningFrom === 'string' ? p.learningFrom : null });
  }
  return out;
}

export function sanitizeHistory(raw: unknown): DecisionRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: DecisionRecord[] = [];
  for (const d of raw) {
    if (!isObj(d) || typeof d.id !== 'string' || typeof d.profileId !== 'string') continue;
    const chosen = sanitizeStart(d.chosen);
    if (!chosen) continue;
    const proposals: ProposalSnapshot[] = [];
    for (const p of Array.isArray(d.proposals) ? d.proposals : []) {
      const s = sanitizeStart(p);
      if (!s || !isObj(p)) continue;
      const n = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
      proposals.push({ ...s, tactical: n(p.tactical), statWin: n(p.statWin), shown: n(p.shown), allowed: p.allowed !== false });
    }
    const sa = isObj(d.statsAvailable) ? d.statsAvailable : {};
    const w = isObj(d.weights) ? d.weights : {};
    const ev = isObj(d.engineVersion) ? d.engineVersion : {};
    out.push({
      id: d.id, profileId: d.profileId, date: str(d.date, 40),
      ownTeamId: str(d.ownTeamId, 80), ownTeamName: str(d.ownTeamName, 120), oppTeamId: str(d.oppTeamId, 80), oppTeamName: str(d.oppTeamName, 120),
      ownLineupId: str(d.ownLineupId, 80), oppLineupId: str(d.oppLineupId, 80),
      ...(isObj(d.sequences) ? { sequences: { own: str(d.sequences.own, 10), opp: str(d.sequences.opp, 10) } } : {}),
      ...(isObj(d.systems) ? { systems: { own: str(d.systems.own, 10), opp: str(d.systems.opp, 10) } } : {}),
      intents: Array.isArray(d.intents) ? d.intents.slice(0, 200) : [],
      statsAvailable: { own: sa.own === true, opp: sa.opp === true },
      criterion: str(d.criterion, 40),
      weights: { tactics: num05(w.tactics) ?? 1, stats: num05(w.stats) ?? 1 },
      proposals, recommended: sanitizeStart(d.recommended), chosen,
      discarded: (Array.isArray(d.discarded) ? d.discarded : []).map(sanitizeStart).filter((x): x is StartKey => x !== null).slice(0, 10),
      reason: str(d.reason), used: sanitizeStart(d.used),
      outcome: d.outcome === 'won' || d.outcome === 'lost' ? d.outcome : 'unknown',
      engineVersion: { coach: str(ev.coach, 40), stats: str(ev.stats, 60) },
    });
  }
  return out;
}
