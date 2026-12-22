// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Evaluation of the starts against the coach's intentions. Everything here is GEOMETRY of the 12
// phases and of the lineups: no statistics, no probabilities. Each intention is measured on its
// own, in phases of the cycle (all equal: without data the phases are not weighted by how often
// they happen). The tactical index only says how much of what the coach asked is met; it is not a
// chance of winning. Nothing is dropped silently: an intention that cannot be measured says why,
// and a start that does not meet a must stays in the table, marked.
//
// Pure module: no React, no storage, no randomness.

import { netPairs } from '../court/netpairs';
import { phasesOf } from '../clash/phases';
import type { MatchupStart, Phase, PhaseSystems } from '../clash/phases';
import { ROTATING_ROLES, roleAtPosition } from '../roles';
import type { Role, RoleSequence } from '../roles';
import { ROTATION_INDEXES, setterPositionOfRotation } from '../rotation/types';
import type { AttackSystem, RotationIndex } from '../rotation/types';
import type { Intent, MatchupIntent, Weights } from './types';
import { DEFAULT_WEIGHTS } from './types';

/** Who plays each role in a lineup (player ids). Null: no lineup chosen for that team. */
export type RoleMap = Partial<Record<Role, string>> | null;
/** The systems of the context, as the phases want them. */
export const systemsOf = (ctx: TacticsContext): PhaseSystems => ({ ...(ctx.ownSystem ? { a: ctx.ownSystem } : {}), ...(ctx.oppSystem ? { b: ctx.oppSystem } : {}) });

export interface TacticsContext {
  own: RoleMap;
  opp: RoleMap;
  /** Role order of each lineup (PSC when absent). */
  ownSequence?: RoleSequence;
  oppSequence?: RoleSequence;
  /** Playing system of each lineup, for the ATT2/ATT3 counts (5-1 when absent). */
  ownSystem?: AttackSystem;
  oppSystem?: AttackSystem;
  /** Optional weight of each of the 12 phases of a start (expected visits, from the data). Absent: all phases count the same. */
  phaseWeight?: (start: MatchupStart) => readonly number[] | null;
}

export type UnresolvedReason = 'ownLineupMissing' | 'oppLineupMissing' | 'playerNotInLineup' | 'playerIsLibero' | 'noPlayerGiven';

export interface IntentResult {
  id: string;
  resolved: boolean;
  reason: UnresolvedReason | null;
  /** Phases (0..11) where the intention's situation happens. For a 'start' intention: [0] when it holds. */
  holds: number[];
  /** Phases looked at (the scope). */
  scoped: number;
  count: number;
  /** want: it happens at least once; avoid: it never happens. Null when not measurable. */
  met: boolean | null;
  /** True when the phases were weighted by expected visits (and not all equal). */
  weighted?: boolean;
  /** 0..1: how much of what the coach asked is met (want: share of phases where it happens; avoid: share where it does not). */
  fraction: number | null;
}

export interface StartEvaluation {
  start: MatchupStart;
  items: IntentResult[];
  /** Tactical index 0..100: the weighted mean of the fractions. Null when no intention can be measured. */
  score: number | null;
  /** False when a mandatory intention is not met. */
  allowed: boolean;
  violatedMandatory: string[];
}

/** A request can name a ROLE instead of an athlete ("role:middle1"): it needs no lineup and keeps working when the lineup changes. */
export const ROLE_PREFIX = 'role:';
export const roleId = (role: Role): string => `${ROLE_PREFIX}${role}`;

/** The role an id stands for: a role id directly, an athlete through the lineup of the side (`missing` says why when there is none). */
function roleOf(map: RoleMap, playerId: string, missing: UnresolvedReason): { role: Role } | { reason: UnresolvedReason } {
  if (playerId.startsWith(ROLE_PREFIX)) {
    const role = ROTATING_ROLES.find((r) => r === playerId.slice(ROLE_PREFIX.length));
    return role ? { role } : { reason: 'noPlayerGiven' };
  }
  if (!map) return { reason: missing };
  const role = ROTATING_ROLES.find((r) => map[r] === playerId);
  if (role) return { role };
  return map.libero === playerId ? { reason: 'playerIsLibero' } : { reason: 'playerNotInLineup' };
}

const unresolved = (id: string, reason: UnresolvedReason): IntentResult => ({ id, resolved: false, reason, holds: [], scoped: 0, count: 0, met: null, fraction: null });

function scopedPhases(intent: Intent, phases: readonly Phase[]): Phase[] {
  return intent.scope.kind === 'all' ? [...phases] : phases.slice(0, Math.max(1, Math.min(12, Math.floor(intent.scope.phases))));
}

const maxCache = new Map<string, { serve: number; receive: number }>();
/**
 * The most times a matchup can happen in one start, in the phases where we serve and in the ones where we receive,
 * looking at the first `scopeLength` phases and at every start. Pure geometry, so it is kept.
 */
export function maxMatchupSeen(mine: Role, theirs: readonly Role[], scopeLength: number, ownSequence: RoleSequence = 'PSC', oppSequence: RoleSequence = 'PSC'): { serve: number; receive: number } {
  const key = `${mine}|${[...theirs].sort().join(',')}|${scopeLength}|${ownSequence}|${oppSequence}`;
  const known = maxCache.get(key);
  if (known) return known;
  const best = { serve: 0, receive: 0 };
  for (const aServesFirst of [true, false]) for (const ra0 of ROTATION_INDEXES) for (const rb0 of ROTATION_INDEXES) {
    const seen = { serve: 0, receive: 0 };
    for (const p of phasesOf(ra0, rb0, aServesFirst).slice(0, scopeLength)) {
      if (netPairs(p.A.setterPosition, p.B.setterPosition, ownSequence, oppSequence).some((pair) => pair.a.role === mine && theirs.includes(pair.b.role))) seen[p.aServes ? 'serve' : 'receive'] += 1;
    }
    best.serve = Math.max(best.serve, seen.serve); best.receive = Math.max(best.receive, seen.receive);
  }
  maxCache.set(key, best);
  return best;
}

/**
 * Every pair of counts (phases at the net, front row only, when we receive and when we serve) a matchup can have
 * in one start, over all 72 starts, in the first `scopeLength` phases: what the coach can really ask for. Sorted by total, then receiving.
 */
export function matchupCountOptions(mine: Role, theirs: readonly Role[], scopeLength: number, ownSequence: RoleSequence = 'PSC', oppSequence: RoleSequence = 'PSC'): Array<{ receive: number; serve: number }> {
  const found = new Map<string, { receive: number; serve: number }>();
  for (const aServesFirst of [true, false]) for (const ra0 of ROTATION_INDEXES) for (const rb0 of ROTATION_INDEXES) {
    const seen = { serve: 0, receive: 0 };
    for (const p of phasesOf(ra0, rb0, aServesFirst).slice(0, scopeLength)) {
      if (netPairs(p.A.setterPosition, p.B.setterPosition, ownSequence, oppSequence).some((pair) => pair.a.role === mine && theirs.includes(pair.b.role))) seen[p.aServes ? 'serve' : 'receive'] += 1;
    }
    found.set(`${seen.receive}|${seen.serve}`, seen);
  }
  return [...found.values()].sort((x, y) => x.receive + x.serve - (y.receive + y.serve) || x.receive - y.receive);
}

/** The pairs of counts of a matchup request (see `matchupCountOptions`); null when it cannot be measured. */
export function countOptionsOf(intent: MatchupIntent, ctx: TacticsContext, scopeLength: number): Array<{ receive: number; serve: number }> | null {
  const mine = roleOf(ctx.own, intent.myPlayerId, 'ownLineupMissing');
  if ('reason' in mine) return null;
  const theirs: Role[] = [];
  for (const id of intent.theirPlayerIds) { const r = roleOf(ctx.opp, id, 'oppLineupMissing'); if ('reason' in r) return null; theirs.push(r.role); }
  return matchupCountOptions(mine.role, theirs, scopeLength, ctx.ownSequence, ctx.oppSequence);
}

/** The most times a matchup request can happen in one start (see `maxMatchupSeen`); null when it cannot be measured. */
export function maxCountsOf(intent: MatchupIntent, ctx: TacticsContext, scopeLength: number): { serve: number; receive: number } | null {
  const mine = roleOf(ctx.own, intent.myPlayerId, 'ownLineupMissing');
  if ('reason' in mine) return null;
  const theirs: Role[] = [];
  for (const id of intent.theirPlayerIds) { const r = roleOf(ctx.opp, id, 'oppLineupMissing'); if ('reason' in r) return null; theirs.push(r.role); }
  return maxMatchupSeen(mine.role, theirs, scopeLength, ctx.ownSequence, ctx.oppSequence);
}

/** Measure one intention on one start. */
export function measureIntent(intent: Intent, start: MatchupStart, phases: readonly Phase[], ctx: TacticsContext): IntentResult {
  const id = intent.id;
  const scope = scopedPhases(intent, phases);
  let holds: (p: Phase) => boolean;
  let mineRole: Role | null = null; let theirRoles: Role[] = [];

  if (intent.kind === 'start') {
    const ok = (intent.myPositions.length === 0 || intent.myPositions.includes(setterPositionOfRotation(start.ra0)))
      && (intent.firstServe === null || (intent.firstServe === 'own') === start.aServesFirst);
    const count = ok ? 1 : 0;
    return { id, resolved: true, reason: null, holds: ok ? [0] : [], scoped: 1, count, met: intent.preference === 'want' ? ok : !ok, fraction: intent.preference === 'want' ? count : 1 - count };
  }

  if (intent.kind === 'matchup') {
    if (intent.theirPlayerIds.length === 0) return unresolved(id, 'noPlayerGiven');
    const mine = roleOf(ctx.own, intent.myPlayerId, 'ownLineupMissing');
    if ('reason' in mine) return unresolved(id, mine.reason);
    const theirs: Role[] = [];
    for (const playerId of intent.theirPlayerIds) {
      const r = roleOf(ctx.opp, playerId, 'oppLineupMissing');
      if ('reason' in r) return unresolved(id, r.reason);
      theirs.push(r.role);
    }
    mineRole = mine.role; theirRoles = theirs;
    holds = (p) => netPairs(p.A.setterPosition, p.B.setterPosition, ctx.ownSequence, ctx.oppSequence).some((pair) => pair.a.role === mine.role && theirs.includes(pair.b.role));
  } else if (intent.kind === 'structure') {
    holds = (p) => (intent.mine === null || p.A.structure === intent.mine) && (intent.theirs === null || p.B.structure === intent.theirs);
  } else {
    const map = intent.side === 'own' ? ctx.own : ctx.opp;
    const r = roleOf(map, intent.playerId, intent.side === 'own' ? 'ownLineupMissing' : 'oppLineupMissing');
    if ('reason' in r) return unresolved(id, r.reason);
    holds = (p) => {
      const serving = intent.side === 'own' ? p.aServes : !p.aServes;
      if (!serving) return false;
      const own = intent.side === 'own' ? p.A : p.B; const other = intent.side === 'own' ? p.B : p.A;
      return roleAtPosition(1, own.setterPosition, intent.side === 'own' ? ctx.ownSequence : ctx.oppSequence) === r.role && (intent.otherRotations.length === 0 || intent.otherRotations.includes(other.setterPosition));
    };
  }

  const hit = scope.filter(holds).map((p) => p.index);
  const counts = intent.kind === 'matchup' ? intent.counts : undefined;
  if (counts && (counts.serve !== null || counts.receive !== null)) {
    // A number of times for the phases where we serve and for the ones where we receive: the closer to what was asked, the better.
    const seen = { serve: scope.filter((p) => p.aServes && hit.includes(p.index)).length, receive: scope.filter((p) => !p.aServes && hit.includes(p.index)).length };
    const asked = (['serve', 'receive'] as const).filter((k) => counts[k] !== null);
    const target = (k: 'serve' | 'receive'): number => (counts[k] === 'max' ? maxMatchupSeen(mineRole!, theirRoles, scope.length, ctx.ownSequence, ctx.oppSequence)[k] : (counts[k] as number));
    const exact = asked.every((k) => seen[k] === target(k));
    const closeness = asked.reduce((a, k) => a + Math.max(0, 1 - Math.abs(seen[k] - target(k)) / 3), 0) / asked.length;
    const want = intent.preference === 'want';
    return { id, resolved: true, reason: null, holds: hit, scoped: scope.length, count: hit.length, met: want ? exact : !exact, fraction: want ? closeness : exact ? 0 : 1 };
  }
  // Equal phases, unless the weights of the phases are given and not all zero in the scope.
  const w = ctx.phaseWeight?.(start) ?? null;
  const scopeWeight = w ? scope.reduce((a, p) => a + (w[p.index] ?? 0), 0) : 0;
  const weighted = !!w && scopeWeight > 1e-9;
  const share = weighted ? hit.reduce((a, i) => a + (w![i] ?? 0), 0) / scopeWeight : hit.length / scope.length;
  // 'always' (a want): the situation must hold in every phase of the scope, not only once.
  const always = intent.preference === 'want' && intent.coverage === 'always';
  // 'at least N times' (a want): N phases of the scope, never more than the scope has.
  const need = always ? scope.length : Math.min(scope.length, Math.max(1, intent.atLeast ?? 1));
  return { id, resolved: true, reason: null, holds: hit, scoped: scope.length, count: hit.length, met: intent.preference === 'want' ? hit.length >= need : hit.length === 0, fraction: intent.preference === 'want' ? (!always && need > 1 ? Math.min(1, share * scope.length / need) : share) : 1 - share, ...(weighted ? { weighted: true } : {}) };
}

export function evaluateStart(start: MatchupStart, intents: readonly Intent[], ctx: TacticsContext, weights: Weights = DEFAULT_WEIGHTS): StartEvaluation {
  const phases = phasesOf(start.ra0, start.rb0, start.aServesFirst, systemsOf(ctx));
  const items = intents.map((i) => measureIntent(i, start, phases, ctx));
  let sum = 0; let total = 0;
  intents.forEach((intent, n) => {
    const f = items[n]!.fraction;
    if (f === null) return;
    const w = weights[intent.priority];
    sum += w * f; total += w;
  });
  const violatedMandatory = intents.filter((intent, n) => intent.mandatory && items[n]!.met === false).map((i) => i.id);
  return { start, items, score: total > 0 ? Math.round((sum / total) * 1000) / 10 : null, allowed: violatedMandatory.length === 0, violatedMandatory };
}

// --- What the coach asked, read on the 12 phases of one start ----------------------------------

/**
 * For a matchup request with several opponents: in which phases my athlete faces each one (0..11),
 * in the order of `theirPlayerIds`. Null when it cannot be measured (lineup missing, athlete not in the lineup).
 */
export function matchupBreakdown(intent: Intent, phases: readonly Phase[], ctx: TacticsContext): Array<{ playerId: string; holds: number[] }> | null {
  if (intent.kind !== 'matchup') return null;
  const mine = roleOf(ctx.own, intent.myPlayerId, 'ownLineupMissing');
  if ('reason' in mine) return null;
  const out: Array<{ playerId: string; holds: number[] }> = [];
  for (const playerId of intent.theirPlayerIds) {
    const r = roleOf(ctx.opp, playerId, 'oppLineupMissing');
    if ('reason' in r) return null;
    out.push({ playerId, holds: phases.filter((p) => netPairs(p.A.setterPosition, p.B.setterPosition, ctx.ownSequence, ctx.oppSequence).some((pair) => pair.a.role === mine.role && pair.b.role === r.role)).map((p) => p.index) });
  }
  return out;
}

/** One request read on the 12 phases of a start: the measure, and for a matchup request the phases of each opponent. */
export interface RequestReading { intent: Intent; result: IntentResult; parts: Array<{ playerId: string; holds: number[] }> | null }

export function readRequests(intents: readonly Intent[], start: MatchupStart, ctx: TacticsContext): RequestReading[] {
  const phases = phasesOf(start.ra0, start.rb0, start.aServesFirst, systemsOf(ctx));
  return intents.map((intent) => ({ intent, result: measureIntent(intent, start, phases, ctx), parts: matchupBreakdown(intent, phases, ctx) }));
}

/**
 * The 12 phases of a start, each with the requests whose situation happens there. `want`: the situation
 * the coach asked for is present; `avoid`: the situation to avoid is present. A request that cannot be
 * measured, or that is about the start itself ('start'), marks no phase. The numbers come from `measureIntent`:
 * nothing is computed twice.
 */
export interface PhaseSituation { index: number; want: string[]; avoid: string[] }

export function phaseSituations(intents: readonly Intent[], start: MatchupStart, ctx: TacticsContext): PhaseSituation[] {
  const phases = phasesOf(start.ra0, start.rb0, start.aServesFirst, systemsOf(ctx));
  const out: PhaseSituation[] = phases.map((p) => ({ index: p.index, want: [], avoid: [] }));
  for (const intent of intents) {
    if (intent.kind === 'start') continue;
    const result = measureIntent(intent, start, phases, ctx);
    if (!result.resolved) continue;
    for (const index of result.holds) (intent.preference === 'want' ? out[index]!.want : out[index]!.avoid).push(intent.id);
  }
  return out;
}

// --- The table of alternatives -----------------------------------------------------------------

export interface Filter {
  /** Opponent start known: only that one. Null: unknown, every one of the six is considered. */
  oppStart: RotationIndex | null;
  /** Who serves first: known, or both are considered. */
  firstServe: 'own' | 'opp' | 'both';
}

/** One alternative for me: a starting rotation and who serves first, looked at against the opponent starts that remain possible. */
export interface Candidate {
  ra0: RotationIndex;
  aServesFirst: boolean;
  evals: StartEvaluation[];
  /** Mean tactical index over the opponent starts considered (null when nothing is measurable). */
  score: number | null;
  /** Worst and best index over the opponent starts considered. */
  worst: number | null;
  best: number | null;
  /** Meets every must against ALL the opponent starts considered. */
  allowed: boolean;
  /** Against how many of the opponent starts considered a must is not met. */
  mandatoryFailures: number;
  /** Mean fraction by intention (same order as the intentions); null when not measurable. */
  fractions: Array<number | null>;
  /** Against how many opponent starts the intention is met. */
  metIn: number[];
  /** No other allowed alternative is at least as good for every intention and better for one. */
  nonDominated: boolean;
}

const mean = (xs: number[]): number | null => (xs.length === 0 ? null : xs.reduce((a, b) => a + b, 0) / xs.length);
const tenth = (x: number | null): number | null => (x === null ? null : Math.round(x * 10) / 10);

export function buildCandidates(intents: readonly Intent[], ctx: TacticsContext, filter: Filter, weights: Weights = DEFAULT_WEIGHTS): Candidate[] {
  const opps = filter.oppStart === null ? ROTATION_INDEXES : [filter.oppStart];
  const serves = filter.firstServe === 'both' ? [true, false] : [filter.firstServe === 'own'];
  const out: Candidate[] = [];
  for (const aServesFirst of serves) for (const ra0 of ROTATION_INDEXES) {
    const evals = opps.map((rb0) => evaluateStart({ ra0, rb0, aServesFirst }, intents, ctx, weights));
    const scores = evals.map((e) => e.score).filter((s): s is number => s !== null);
    const fractions = intents.map((_, n) => mean(evals.map((e) => e.items[n]!.fraction).filter((f): f is number => f !== null)));
    out.push({
      ra0, aServesFirst, evals,
      score: tenth(mean(scores)), worst: scores.length ? Math.min(...scores) : null, best: scores.length ? Math.max(...scores) : null,
      allowed: evals.every((e) => e.allowed), mandatoryFailures: evals.filter((e) => !e.allowed).length,
      fractions, metIn: intents.map((_, n) => evals.filter((e) => e.items[n]!.met === true).length),
      nonDominated: false,
    });
  }
  markNonDominated(out);
  return out;
}

/** Pareto set on the mean fractions of the measurable intentions. Among the alternatives that meet every must, or among all when none does. */
function markNonDominated(list: Candidate[]): void {
  const pool = list.some((c) => c.allowed) ? list.filter((c) => c.allowed) : list;
  const idx = pool[0]?.fractions.map((f, n) => (f === null ? -1 : n)).filter((n) => n >= 0) ?? [];
  const key = (x: number | null): number => Math.round((x ?? 0) * 1000);
  for (const c of pool) {
    c.nonDominated = !pool.some((o) => o !== c
      && idx.every((n) => key(o.fractions[n]!) >= key(c.fractions[n]!))
      && idx.some((n) => key(o.fractions[n]!) > key(c.fractions[n]!)));
  }
}

// --- Compatibility of the intentions -----------------------------------------------------------

export interface Compatibility {
  /** Intentions no start can meet. */
  impossible: string[];
  /** Pairs no start can meet together. */
  incompatiblePairs: Array<[string, string]>;
  /** No start meets all the musts together: the musts that clash, as ids (empty when they can all be met). */
  mandatoryConflict: string[];
}

/** Over every start of the filter: which intentions can be met, and which pairs cannot be met together. */
export function checkCompatibility(intents: readonly Intent[], ctx: TacticsContext, filter: Filter): Compatibility {
  const opps = filter.oppStart === null ? ROTATION_INDEXES : [filter.oppStart];
  const serves = filter.firstServe === 'both' ? [true, false] : [filter.firstServe === 'own'];
  const rows: StartEvaluation[] = [];
  for (const aServesFirst of serves) for (const ra0 of ROTATION_INDEXES) for (const rb0 of opps) rows.push(evaluateStart({ ra0, rb0, aServesFirst }, intents, ctx));
  const measurable = intents.map((_, n) => n).filter((n) => rows.every((r) => r.items[n]!.resolved));
  const meets = (n: number) => (r: StartEvaluation): boolean => r.items[n]!.met === true;
  const impossible = measurable.filter((n) => !rows.some(meets(n))).map((n) => intents[n]!.id);
  const incompatiblePairs: Array<[string, string]> = [];
  for (const a of measurable) for (const b of measurable) {
    if (b <= a || impossible.includes(intents[a]!.id) || impossible.includes(intents[b]!.id)) continue;
    if (!rows.some((r) => meets(a)(r) && meets(b)(r))) incompatiblePairs.push([intents[a]!.id, intents[b]!.id]);
  }
  const musts = measurable.filter((n) => intents[n]!.mandatory);
  const mandatoryConflict = musts.length > 0 && !rows.some((r) => musts.every((n) => meets(n)(r))) ? musts.map((n) => intents[n]!.id) : [];
  return { impossible, incompatiblePairs, mandatoryConflict };
}

// --- Explanation -------------------------------------------------------------------------------

export interface Explanation {
  met: string[];
  unmet: string[];
  unresolved: string[];
  violatedMandatory: string[];
  nonDominated: boolean;
  /** Intentions for which this alternative has the best mean fraction of all alternatives (ties included). */
  bestFor: string[];
  /** Intentions that do not tell the alternatives apart (the same for all): they cannot decide anything. */
  neutral: string[];
  /** Intentions where another alternative does better, with the gap in percentage points. */
  worseFor: Array<{ id: string; gap: number }>;
  /** Phases (1..12) where each met intention happens, in the first opponent start considered: the matchups that decide. */
  decisivePhases: Record<string, number[]>;
}

export function explainCandidate(candidate: Candidate, all: readonly Candidate[], intents: readonly Intent[]): Explanation {
  const met: string[] = []; const unmet: string[] = []; const unresolvedIds: string[] = [];
  const bestFor: string[] = []; const neutral: string[] = []; const worseFor: Array<{ id: string; gap: number }> = [];
  const decisivePhases: Record<string, number[]> = {};
  intents.forEach((intent, n) => {
    const f = candidate.fractions[n];
    if (f === null || f === undefined) { unresolvedIds.push(intent.id); return; }
    (candidate.metIn[n]! * 2 >= candidate.evals.length ? met : unmet).push(intent.id);
    const bestF = Math.max(...all.map((c) => c.fractions[n] ?? 0));
    const worstF = Math.min(...all.map((c) => c.fractions[n] ?? 0));
    if (Math.round(bestF * 1000) === Math.round(worstF * 1000)) { neutral.push(intent.id); return; }
    if (Math.round(f * 1000) >= Math.round(bestF * 1000)) bestFor.push(intent.id);
    else worseFor.push({ id: intent.id, gap: Math.round((bestF - f) * 1000) / 10 });
    const first = candidate.evals[0]!.items[n]!;
    if (first.holds.length > 0) decisivePhases[intent.id] = first.holds.map((p) => p + 1);
  });
  return { met, unmet, unresolved: unresolvedIds, violatedMandatory: [...new Set(candidate.evals.flatMap((e) => e.violatedMandatory))], nonDominated: candidate.nonDominated, bestFor, neutral, worseFor, decisivePhases };
}
