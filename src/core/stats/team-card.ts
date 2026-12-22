// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The card of a team: what its archived matches say, in a few lines. Only observed counts and rates from counts (won / rallies),
// each with its sample: nothing here is an estimate or a rally win probability. Pure TypeScript.

import type { MatchRecord } from './archive';
import { DEFAULT_SHRINKAGE_K, reliabilityOf, shrunkRate, type Reliability } from './profile';
import type { SetterPosition } from './sequence';

/** How many rotations are listed as best in receive and worst in serve. */
export const CARD_ROTATIONS = 2;
/** How many servers and starts are listed. */
export const CARD_TOP = 3;
/** Fewest service turns for a server to be ranked by serves in a row: with fewer the average says little. */
export const MIN_SERVER_TURNS = 3;

export interface RotationRate {
  setterPosition: SetterPosition; rallies: number; won: number; rate: number; reliability: Reliability;
  /** The rate pulled toward the team average (same shrinkage as the engine): used to rank, so 1 of 1 does not beat 60 of 100. */
  adjusted: number;
}
export interface ServerRun { number: string; turns: number; serves: number; average: number }
export interface StartCount { setterPosition: SetterPosition; sets: number }

export interface TeamCard {
  matches: number;
  sets: number;
  rallies: number;
  /** Rotations with the highest share of receive (CP) rallies won, best first. */
  bestReceive: RotationRate[];
  /** Rotations with the lowest share of serve (BP) rallies won, worst first. */
  worstServe: RotationRate[];
  /** Matches that carry the order of the rallies: the lines below come only from them. */
  withSequence: number;
  /** Full laps of the six rotations per match (service turns / 6), null without sequences. */
  lapsPerMatch: number | null;
  /** Servers with the most serves in a row on average (at least MIN_SERVER_TURNS turns). */
  servers: ServerRun[];
  /** Starts of the sets the team served first, and of those it received first, most frequent first. */
  startsServe: StartCount[];
  startsReceive: StartCount[];
  setsServeFirst: number;
  setsReceiveFirst: number;
}

const POS: readonly SetterPosition[] = [1, 2, 3, 4, 5, 6];

function rates(records: readonly MatchRecord[], kind: 'cp' | 'bp', k: number): RotationRate[] {
  const list = POS.map((p) => {
    let rallies = 0;
    let won = 0;
    for (const r of records) {
      const row = r.data.rotations.find((x) => x.setterPosition === p);
      if (row) { rallies += row[kind].rallies; won += row[kind].won; }
    }
    return { setterPosition: p, rallies, won, rate: rallies > 0 ? won / rallies : 0, reliability: reliabilityOf(rallies), adjusted: 0 };
  }).filter((x) => x.rallies > 0);
  const all = list.reduce((a, x) => ({ won: a.won + x.won, rallies: a.rallies + x.rallies }), { won: 0, rallies: 0 });
  const average = all.rallies > 0 ? all.won / all.rallies : 0;
  return list.map((x) => ({ ...x, adjusted: shrunkRate(x.won, x.rallies, average, k) }));
}

/** Rotations with too few rallies (low reliability) come after the others, whatever their rate. */
const lowLast = (a: RotationRate, b: RotationRate): number => Number(a.reliability === 'low') - Number(b.reliability === 'low');

function topStarts(counts: Map<SetterPosition, number>): StartCount[] {
  return [...counts.entries()].map(([setterPosition, sets]) => ({ setterPosition, sets }))
    .sort((a, b) => b.sets - a.sets || a.setterPosition - b.setterPosition).slice(0, CARD_TOP);
}

/** The card of a team from its records (the ones chosen for the analysis). */
export function teamCard(records: readonly MatchRecord[], k = DEFAULT_SHRINKAGE_K): TeamCard {
  const cp = rates(records, 'cp', k);
  const bp = rates(records, 'bp', k);
  const seq = records.map((r) => r.sequence).filter((s) => s !== undefined);
  const servers = new Map<string, { turns: number; serves: number }>();
  const serveFirst = new Map<SetterPosition, number>();
  const receiveFirst = new Map<SetterPosition, number>();
  let turns = 0;
  let setsServeFirst = 0;
  let setsReceiveFirst = 0;
  for (const s of seq) {
    turns += s.serveTurns;
    for (const x of s.servers) {
      const c = servers.get(x.number) ?? { turns: 0, serves: 0 };
      c.turns += x.turns; c.serves += x.serves;
      servers.set(x.number, c);
    }
    for (const st of s.starts) {
      if (st.serving) setsServeFirst += 1; else setsReceiveFirst += 1;
      if (st.setterPosition === null) continue;
      const m = st.serving ? serveFirst : receiveFirst;
      m.set(st.setterPosition, (m.get(st.setterPosition) ?? 0) + 1);
    }
  }
  return {
    matches: records.reduce((n, r) => n + r.data.sample.matches, 0),
    sets: records.reduce((n, r) => n + r.data.sample.sets, 0),
    rallies: records.reduce((n, r) => n + r.data.sample.rallies, 0),
    bestReceive: [...cp].sort((a, b) => lowLast(a, b) || b.adjusted - a.adjusted || b.rallies - a.rallies).slice(0, CARD_ROTATIONS),
    worstServe: [...bp].sort((a, b) => lowLast(a, b) || a.adjusted - b.adjusted || b.rallies - a.rallies).slice(0, CARD_ROTATIONS),
    withSequence: seq.length,
    lapsPerMatch: seq.length > 0 ? turns / 6 / seq.length : null,
    servers: [...servers.entries()].map(([number, c]) => ({ number, ...c, average: c.serves / c.turns }))
      .filter((x) => x.turns >= MIN_SERVER_TURNS)
      .sort((a, b) => b.average - a.average || b.turns - a.turns).slice(0, CARD_TOP),
    startsServe: topStarts(serveFirst),
    startsReceive: topStarts(receiveFirst),
    setsServeFirst,
    setsReceiveFirst,
  };
}
