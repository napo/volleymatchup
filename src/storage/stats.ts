// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Rally counts of a team (imported or typed), kept apart from the roster in the local settings store,
// keyed by team id. What is read back is validated again with the contract: a damaged record is dropped.

import { validateRotationsData, type MatchupRotationsData } from '../core/stats/exchange';
import { readSetting, writeSetting } from './db';

const KEY = 'stats';

export interface StatsEntry { data: MatchupRotationsData; origin: 'import' | 'manual'; savedAt: string }
export type StatsByTeam = Record<string, StatsEntry>;

export function sanitizeStats(raw: unknown): StatsByTeam {
  const out: StatsByTeam = {};
  if (typeof raw !== 'object' || raw === null) return out;
  for (const [id, e] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof e !== 'object' || e === null) continue;
    const r = validateRotationsData((e as { data?: unknown }).data);
    if (!r.ok) continue;
    const o = (e as { origin?: unknown; savedAt?: unknown });
    out[id] = { data: r.data, origin: o.origin === 'manual' ? 'manual' : 'import', savedAt: typeof o.savedAt === 'string' ? o.savedAt : '' };
  }
  return out;
}

export async function loadStats(): Promise<StatsByTeam> { return sanitizeStats(await readSetting<unknown>(KEY)); }
export const saveStats = (stats: StatsByTeam): Promise<boolean> => writeSetting(KEY, stats);
