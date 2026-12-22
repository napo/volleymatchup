// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Athlete-against-athlete requests read together. One athlete faces one athlete at a time, so two
// requests can compete for the same phases: this module says when they cannot happen in the same
// phase, when one already includes another, and, when no start meets all of them, lists every start
// with how many times each matchup happens so that the coach decides where to give way. It never
// chooses: the options are ordered by how far they are from what was asked, nothing more.
//
// Pure module: no React, no storage.

import { phasesOf } from '../clash/phases';
import type { MatchupStart } from '../clash/phases';
import { ROTATION_INDEXES } from '../rotation/types';
import { maxCountsOf, measureIntent, systemsOf } from './evaluate';
import type { Filter, TacticsContext } from './evaluate';
import type { Intent, MatchupIntent, ServeIntent } from './types';

export interface MatchupOption {
  start: MatchupStart;
  /** Times each request happens, in the phases where we serve (BP) and where we receive (CP). */
  seen: Record<string, { serve: number; receive: number }>;
  /** Phases missing from what each request asked (0: asked is met). */
  shortfall: Record<string, number>;
  total: number;
  allMet: boolean;
  /** Requests marked as a must that this start does not meet: a stronger request that wins over the others. */
  mustBroken: string[];
}

export interface MatchupAnalysis {
  /** The requests read together: wanted athlete-against-athlete matchups and wanted serves that can be measured. */
  ids: string[];
  /** Pairs that never happen in the same phase in any start: each phase can serve one or the other. */
  exclusive: Array<[string, string]>;
  /** `by` happens only where `covered` happens too: the second adds nothing. */
  covers: Array<{ by: string; covered: string }>;
  /** Requests of the list that are the serve of an athlete, which can give way to a matchup. */
  serveIds: string[];
  /** At least one start meets every request together. */
  feasible: boolean;
  /** Every start of the filter, the closest to what was asked first. */
  options: MatchupOption[];
}

type Compared = MatchupIntent | ServeIntent;
const isCompared = (i: Intent): i is Compared => (i.kind === 'matchup' || i.kind === 'serve') && i.preference === 'want';
const hasCounts = (i: Compared): i is MatchupIntent => i.kind === 'matchup' && !!i.counts && (i.counts.serve !== null || i.counts.receive !== null);

/** Null when fewer than two wanted matchups can be measured: there is nothing to put side by side. */
export function analyzeMatchups(intents: readonly Intent[], ctx: TacticsContext, filter: Filter): MatchupAnalysis | null {
  const opps = filter.oppStart === null ? ROTATION_INDEXES : [filter.oppStart];
  const serves = filter.firstServe === 'both' ? [true, false] : [filter.firstServe === 'own'];
  const starts: MatchupStart[] = [];
  for (const aServesFirst of serves) for (const ra0 of ROTATION_INDEXES) for (const rb0 of opps) starts.push({ ra0, rb0, aServesFirst });
  const all = intents.filter(isCompared);
  const list = all.filter((i) => measureIntent(i, starts[0]!, phasesOf(starts[0]!.ra0, starts[0]!.rb0, starts[0]!.aServesFirst, systemsOf(ctx)), ctx).resolved);
  if (list.length < 2) return null;

  // Phases (by start and index) where each request happens, and how each start does.
  const together = new Map<string, boolean>(); // pairs seen in the same phase
  const inside = new Map<string, boolean>(); // pairs where a's phases are always inside b's
  const options: MatchupOption[] = [];
  const key = (a: string, b: string): string => `${a}|${b}`;
  const held = new Set<string>();
  for (const a of list) for (const b of list) if (a !== b) inside.set(key(a.id, b.id), true);
  for (const start of starts) {
    const phases = phasesOf(start.ra0, start.rb0, start.aServesFirst, systemsOf(ctx));
    const results = list.map((i) => measureIntent(i, start, phases, ctx));
    const seen: MatchupOption['seen'] = {}; const shortfall: MatchupOption['shortfall'] = {};
    list.forEach((intent, n) => {
      const r = results[n]!;
      const scope = intent.scope.kind === 'all' ? phases : phases.slice(0, Math.max(1, Math.min(12, Math.floor(intent.scope.phases))));
      const s = { serve: scope.filter((p) => p.aServes && r.holds.includes(p.index)).length, receive: scope.filter((p) => !p.aServes && r.holds.includes(p.index)).length };
      seen[intent.id] = s;
      if (hasCounts(intent)) {
        const sc = intent.counts!;
        let miss = 0;
        for (const k of ['serve', 'receive'] as const) {
          const want = sc[k];
          if (want === null) continue;
          const target = want === 'max' ? (maxCountsOf(intent, ctx, scope.length)?.[k] ?? 0) : want;
          miss += Math.abs(s[k] - target);
        }
        shortfall[intent.id] = miss;
      } else {
        const hits = r.holds.length;
        shortfall[intent.id] = (intent as Intent).kind === 'matchup' && intent.coverage === 'always' ? scope.length - hits : Math.max(0, Math.min(scope.length, intent.atLeast ?? 1) - hits);
      }
    });
    options.push({ start, seen, shortfall, total: Object.values(shortfall).reduce((x, y) => x + y, 0), allMet: Object.values(shortfall).every((m) => m === 0), mustBroken: list.filter((i) => i.mandatory && shortfall[i.id]! > 0).map((i) => i.id) });
    for (const a of list) for (const b of list) {
      if (a === b) continue;
      const ha = results[list.indexOf(a)]!.holds; const hb = results[list.indexOf(b)]!.holds;
      if (ha.length > 0) held.add(a.id);
      if (a.id < b.id && ha.some((x) => hb.includes(x))) together.set(key(a.id, b.id), true);
      if (!ha.every((x) => hb.includes(x))) inside.set(key(a.id, b.id), false);
    }
  }

  const exclusive: Array<[string, string]> = [];
  const covers: MatchupAnalysis['covers'] = [];
  const rank = (i: Compared): number => (hasCounts(i) ? 3 : i.coverage === 'always' ? 2 : (i.atLeast ?? 1) > 1 ? 1.5 : 1);
  list.forEach((a, n) => list.forEach((b, m) => {
    if (m <= n) return;
    if (!together.get(key(a.id, b.id)) && !together.get(key(b.id, a.id))) exclusive.push([a.id, b.id]);
    else if (!hasCounts(a) && !hasCounts(b)) {
      const aInB = held.has(a.id) && inside.get(key(a.id, b.id)) === true && rank(a) >= rank(b);
      const bInA = held.has(b.id) && inside.get(key(b.id, a.id)) === true && rank(b) >= rank(a);
      if (aInB) covers.push({ by: a.id, covered: b.id });
      else if (bInA) covers.push({ by: b.id, covered: a.id });
    }
  }));
  options.sort((x, y) => x.mustBroken.length - y.mustBroken.length || x.total - y.total || Number(y.start.aServesFirst) - Number(x.start.aServesFirst) || x.start.ra0 - y.start.ra0 || x.start.rb0 - y.start.rb0);
  return { ids: list.map((i) => i.id), exclusive, covers, serveIds: list.filter((i) => i.kind === 'serve').map((i) => i.id), feasible: options.some((o) => o.allMet), options };
}
