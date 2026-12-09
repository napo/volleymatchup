// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The "matchup-rotations" exchange contract, version 1 (docs/data-exchange.md and
// docs/schemas/matchup-rotations-1.schema.json): types and a strict validator. Pure TypeScript.
// A rate is always won / rallies, computed here from counts. Points per turn and the share of
// BP points are not part of the contract: they are not rally win probabilities.

export interface RallyCount { rallies: number; won: number }
export interface BpCount extends RallyCount { turns?: number }

export interface RotationCounts { setterPosition: 1 | 2 | 3 | 4 | 5 | 6; bp: BpCount; cp: RallyCount }

export interface PairingCounts { own: number; opponent: number; bp: RallyCount; cp: RallyCount }

export interface MatchupRotationsData {
  format: 'matchup-rotations';
  version: 1;
  source: { app: string; version: string; exportedAt: string; url?: string };
  team: { name: string; system?: '5-1' | 'unknown' };
  period?: { from?: string; to?: string };
  sample: { matches: number; sets: number; rallies: number; excludedRallies?: number; reconstructed?: boolean };
  rotations: RotationCounts[];
  pairings?: PairingCounts[];
  notes?: string;
}

export type IssueCode = 'notObject' | 'badFormat' | 'unknownVersion' | 'unknownKey' | 'badSource' | 'badTeam' | 'badSystem' | 'badSample' | 'badCount' | 'wonOverRallies' | 'badPosition' | 'duplicatePosition' | 'needSix' | 'badPairings' | 'badPairing' | 'badNotes' | 'tooLarge' | 'badJson' | 'badShare' | 'unrecognised';
export type ExchangeIssue = { path: string; code: IssueCode };
export type ExchangeResult = { ok: true; data: MatchupRotationsData } | { ok: false; issues: ExchangeIssue[] };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 1_000_000;
const isPos = (v: unknown): boolean => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 6;
const str = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;

function rallyCount(v: unknown, path: string, issues: ExchangeIssue[], withTurns: boolean): RallyCount | null {
  if (!isObj(v)) { issues.push({ path, code: 'notObject' }); return null; }
  if (!isCount(v.rallies)) { issues.push({ path: path + '.rallies', code: 'badCount' }); return null; }
  if (!isCount(v.won)) { issues.push({ path: path + '.won', code: 'badCount' }); return null; }
  if (v.won > v.rallies) { issues.push({ path: path + '.won', code: 'wonOverRallies' }); return null; }
  const out: BpCount = { rallies: v.rallies, won: v.won };
  if (withTurns && v.turns !== undefined) {
    if (!isCount(v.turns)) { issues.push({ path: path + '.turns', code: 'badCount' }); return null; }
    out.turns = v.turns;
  }
  return out;
}

/** Validates an already parsed value against the contract. Unknown versions and unknown keys are rejected. */
export function validateRotationsData(input: unknown): ExchangeResult {
  const issues: ExchangeIssue[] = [];
  if (!isObj(input)) return { ok: false, issues: [{ path: '', code: 'notObject' }] };
  if (input.format !== 'matchup-rotations') issues.push({ path: 'format', code: 'badFormat' });
  if (input.version !== 1) issues.push({ path: 'version', code: 'unknownVersion' });
  if (issues.length) return { ok: false, issues };
  const known = ['format', 'version', 'source', 'team', 'period', 'sample', 'rotations', 'pairings', 'notes'];
  for (const k of Object.keys(input)) if (!known.includes(k)) issues.push({ path: k, code: 'unknownKey' });

  const src = input.source;
  if (!isObj(src) || !str(src.app, 80) || !str(src.version, 40) || !str(src.exportedAt, 40)) issues.push({ path: 'source', code: 'badSource' });
  const team = input.team;
  if (!isObj(team) || !str(team.name, 120) || team.name.trim() === '') issues.push({ path: 'team.name', code: 'badTeam' });
  else if (team.system !== undefined && team.system !== '5-1' && team.system !== 'unknown') issues.push({ path: 'team.system', code: 'badSystem' });
  const sample = input.sample;
  if (!isObj(sample) || !isCount(sample.matches) || !isCount(sample.sets) || !isCount(sample.rallies)) issues.push({ path: 'sample', code: 'badSample' });
  else if (sample.excludedRallies !== undefined && !isCount(sample.excludedRallies)) issues.push({ path: 'sample.excludedRallies', code: 'badCount' });
  if (input.period !== undefined && !isObj(input.period)) issues.push({ path: 'period', code: 'notObject' });
  if (input.notes !== undefined && !str(input.notes, 1000)) issues.push({ path: 'notes', code: 'badNotes' });

  const rotations: RotationCounts[] = [];
  if (!Array.isArray(input.rotations) || input.rotations.length !== 6) issues.push({ path: 'rotations', code: 'needSix' });
  else {
    const seen = new Set<number>();
    input.rotations.forEach((r: unknown, i: number) => {
      const p = 'rotations[' + i + ']';
      if (!isObj(r) || !isPos(r.setterPosition)) { issues.push({ path: p + '.setterPosition', code: 'badPosition' }); return; }
      if (seen.has(r.setterPosition as number)) { issues.push({ path: p + '.setterPosition', code: 'duplicatePosition' }); return; }
      seen.add(r.setterPosition as number);
      const bp = rallyCount(r.bp, p + '.bp', issues, true);
      const cp = rallyCount(r.cp, p + '.cp', issues, false);
      if (bp && cp) rotations.push({ setterPosition: r.setterPosition as RotationCounts['setterPosition'], bp, cp });
    });
  }
  const pairings: PairingCounts[] = [];
  if (input.pairings !== undefined) {
    if (!Array.isArray(input.pairings) || input.pairings.length > 72) issues.push({ path: 'pairings', code: 'badPairings' });
    else input.pairings.forEach((r: unknown, i: number) => {
      const p = 'pairings[' + i + ']';
      if (!isObj(r) || !isPos(r.own) || !isPos(r.opponent)) { issues.push({ path: p, code: 'badPairing' }); return; }
      const bp = rallyCount(r.bp, p + '.bp', issues, false);
      const cp = rallyCount(r.cp, p + '.cp', issues, false);
      if (bp && cp) pairings.push({ own: r.own as number, opponent: r.opponent as number, bp, cp });
    });
  }
  if (issues.length) return { ok: false, issues };
  const s = sample as Record<string, number | boolean | undefined>;
  const data: MatchupRotationsData = {
    format: 'matchup-rotations', version: 1,
    source: { app: (src as Record<string, string>).app!, version: (src as Record<string, string>).version!, exportedAt: (src as Record<string, string>).exportedAt!, ...(typeof (src as Record<string, unknown>).url === 'string' ? { url: (src as Record<string, string>).url } : {}) },
    team: { name: (team as Record<string, string>).name!.trim(), ...((team as Record<string, unknown>).system ? { system: (team as Record<string, unknown>).system as '5-1' | 'unknown' } : {}) },
    sample: { matches: s.matches as number, sets: s.sets as number, rallies: s.rallies as number, ...(s.excludedRallies !== undefined ? { excludedRallies: s.excludedRallies as number } : {}), ...(typeof s.reconstructed === 'boolean' ? { reconstructed: s.reconstructed } : {}) },
    rotations: rotations.sort((a, b) => a.setterPosition - b.setterPosition),
    ...(pairings.length ? { pairings } : {}),
    ...(typeof input.notes === 'string' ? { notes: input.notes } : {}),
  };
  if (isObj(input.period)) data.period = { ...(typeof input.period.from === 'string' ? { from: input.period.from } : {}), ...(typeof input.period.to === 'string' ? { to: input.period.to } : {}) };
  return { ok: true, data };
}

/** Parses a JSON text (at most 64 KB) and validates it. */
export const MAX_EXCHANGE_CHARS = 65536;
export function parseRotationsJson(text: string): ExchangeResult {
  if (text.length > MAX_EXCHANGE_CHARS) return { ok: false, issues: [{ path: '', code: 'tooLarge' }] };
  let value: unknown;
  try { value = JSON.parse(text); } catch { return { ok: false, issues: [{ path: '', code: 'badJson' }] }; }
  return validateRotationsData(value);
}
