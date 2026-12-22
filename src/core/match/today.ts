// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { type MatchupStart, phaseSequence } from '../clash/phases';
import { ROTATION_INDEXES, type RotationIndex } from '../rotation/types';

/**
 * The match being played today, set by set: what the coach writes down between sets. It serves only the reasoning of the next
 * set. The phases where the team suffered are the coach's sensation, never a statistic, and are kept apart from imported data.
 */
export interface SetPlayed {
  /** 1..5. */
  n: number;
  own: number;
  opp: number;
  /** The start both teams really used, and who served first. */
  start: MatchupStart;
  /** Phases (0..11 of that start) where the coach felt the team suffered: a sensation. */
  suffered: number[];
}

export interface TodayMatch {
  id: string;
  /** YYYY-MM-DD. */
  date: string;
  ownTeamId: string;
  oppTeamId: string;
  ownName: string;
  oppName: string;
  sets: SetPlayed[];
  closed: boolean;
}

export const SETS_TO_WIN = 3;
export const MAX_SETS = 5;

/** Points of a set: 15 in the fifth (tie-break), 25 otherwise. */
export const targetOf = (n: number): number => (n >= MAX_SETS ? 15 : 25);
export const isTieBreak = (n: number): boolean => n >= MAX_SETS;

/** A finished set: the winner reached the target with two points of lead (or more, after the target only by two). */
export function isFinishedScore(own: number, opp: number, n: number): boolean {
  const target = targetOf(n);
  const hi = Math.max(own, opp), lo = Math.min(own, opp);
  if (!Number.isInteger(own) || !Number.isInteger(opp) || lo < 0) return false;
  if (hi < target || hi - lo < 2) return false;
  return hi === target || hi - lo === 2;
}

export function setsWon(match: TodayMatch): { own: number; opp: number } {
  let own = 0, opp = 0;
  for (const s of match.sets) { if (s.own > s.opp) own += 1; else if (s.opp > s.own) opp += 1; }
  return { own, opp };
}

export const isOver = (match: TodayMatch): boolean => {
  const w = setsWon(match);
  return match.closed || w.own >= SETS_TO_WIN || w.opp >= SETS_TO_WIN || match.sets.length >= MAX_SETS;
};

export const nextSetNumber = (match: TodayMatch): number => match.sets.length + 1;

/**
 * Who serves first in the next set, when the rule says it: the team that received first in a set serves first in the next one.
 * The tie-break has its own toss: null, the coach says.
 */
export function nextFirstServe(match: TodayMatch): boolean | null {
  const n = nextSetNumber(match);
  const last = match.sets[match.sets.length - 1];
  if (!last || isTieBreak(n)) return null;
  return !last.start.aServesFirst;
}

/** The opponent's start in the sets played, in order: did they change it? */
export const oppStarts = (match: TodayMatch): RotationIndex[] => match.sets.map((s) => s.start.rb0);

export interface SufferedRotation {
  rotation: RotationIndex;
  /** Sets in which the coach marked at least one phase of this rotation of my team. */
  sets: number;
}

/** My rotations where the coach felt the team suffered today, most often first. The sample (sets played) goes with it. */
export function sufferedRotations(match: TodayMatch): { rows: SufferedRotation[]; setsPlayed: number } {
  const count = new Map<RotationIndex, number>();
  for (const s of match.sets) {
    const seq = phaseSequence(s.start.ra0, s.start.rb0, s.start.aServesFirst);
    const rotations = new Set<RotationIndex>(s.suffered.map((i) => seq[i]?.ra).filter((r): r is RotationIndex => r !== undefined));
    for (const r of rotations) count.set(r, (count.get(r) ?? 0) + 1);
  }
  const rows = [...count.entries()].map(([rotation, sets]) => ({ rotation, sets })).sort((a, b) => b.sets - a.sets || a.rotation - b.rotation);
  return { rows, setsPlayed: match.sets.length };
}

/** In a start, the first phase (0..11) where a rotation of my team comes on court. */
export function firstPhaseOf(start: MatchupStart, rotation: RotationIndex): number {
  return phaseSequence(start.ra0, start.rb0, start.aServesFirst).findIndex((p) => p.ra === rotation);
}

export function newTodayMatch(id: string, date: string, own: { id: string; name: string }, opp: { id: string; name: string }): TodayMatch {
  return { id, date, ownTeamId: own.id, oppTeamId: opp.id, ownName: own.name, oppName: opp.name, sets: [], closed: false };
}

export function withSet(match: TodayMatch, set: Omit<SetPlayed, 'n'>): TodayMatch {
  if (isOver(match)) return match;
  return { ...match, sets: [...match.sets, { ...set, n: nextSetNumber(match), suffered: [...new Set(set.suffered)].filter((i) => i >= 0 && i < 12).sort((a, b) => a - b) }] };
}

export const withoutLastSet = (match: TodayMatch): TodayMatch => ({ ...match, closed: false, sets: match.sets.slice(0, -1) });

const isRotation = (v: unknown): v is RotationIndex => typeof v === 'number' && (ROTATION_INDEXES as readonly number[]).includes(v);

/** A stored match, or null when it is not one. */
export function sanitizeToday(raw: unknown): TodayMatch | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const str = (k: string): string => (typeof r[k] === 'string' ? (r[k] as string) : '');
  if (!str('id') || !Array.isArray(r.sets)) return null;
  const sets: SetPlayed[] = [];
  for (const s of r.sets as unknown[]) {
    if (!s || typeof s !== 'object') return null;
    const x = s as Record<string, unknown>;
    const st = x.start as Record<string, unknown> | undefined;
    if (typeof x.own !== 'number' || typeof x.opp !== 'number' || !st || !isRotation(st.ra0) || !isRotation(st.rb0) || typeof st.aServesFirst !== 'boolean') return null;
    const suffered = Array.isArray(x.suffered) ? (x.suffered as unknown[]).filter((i): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < 12) : [];
    sets.push({ n: sets.length + 1, own: x.own, opp: x.opp, start: { ra0: st.ra0, rb0: st.rb0, aServesFirst: st.aServesFirst }, suffered });
  }
  return { id: str('id'), date: str('date'), ownTeamId: str('ownTeamId'), oppTeamId: str('oppTeamId'), ownName: str('ownName'), oppName: str('oppName'), sets: sets.slice(0, MAX_SETS), closed: r.closed === true };
}
