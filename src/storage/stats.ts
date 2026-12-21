// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Rally counts of a team as the analysis reads them: the sum of the matches of the archive that belong to the team
// (storage/matches.ts), limited to the latest N when the user chose a period. A team without a match has no entry.
// Records not yet matched to a team (teamId null) are in no analysis.

import { latestMatches, recordsOfTeam, sumRotations, type MatchRecord } from '../core/stats/archive';
import type { MatchupRotationsData } from '../core/stats/exchange';
import { readSetting, writeSetting } from './db';
import { listMatches } from './matches';

const PERIOD_KEY = 'statsPeriod';

/** `withSequence`: how many of the matches also carry the order of the rallies (set starts, service turns, serves in a row). */
export interface StatsEntry { data: MatchupRotationsData; origin: 'import' | 'manual'; savedAt: string; matches: number; withSequence: number }
export type StatsByTeam = Record<string, StatsEntry>;

/** How many of the latest matches of a team are summed; null = all of them. */
export type StatsPeriod = number | null;
export const PERIOD_CHOICES: readonly StatsPeriod[] = [null, 3, 5, 10];

export async function loadPeriod(): Promise<StatsPeriod> {
  const v = await readSetting<unknown>(PERIOD_KEY);
  return typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : null;
}
export const savePeriod = (p: StatsPeriod): Promise<boolean> => writeSetting(PERIOD_KEY, p);

/** The entries per team from the records; pure. */
export function statsFromRecords(records: readonly MatchRecord[], period: StatsPeriod): StatsByTeam {
  const out: StatsByTeam = {};
  for (const id of new Set(records.map((r) => r.teamId).filter((x): x is string => x !== null))) {
    const chosen = latestMatches(recordsOfTeam(records, id), period);
    const data = sumRotations(chosen, chosen[0]?.data.team.name);
    if (!data) continue;
    out[id] = { data, origin: chosen.every((r) => r.source === 'manual') ? 'manual' : 'import', savedAt: chosen.map((r) => r.importedAt).sort().at(-1) ?? '', matches: chosen.length, withSequence: chosen.filter((r) => r.sequence).length };
  }
  return out;
}

export async function loadStats(): Promise<StatsByTeam> {
  return statsFromRecords(await listMatches(), await loadPeriod());
}
