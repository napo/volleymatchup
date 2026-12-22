// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The weights the coach sets in Informazioni: how much the requests and the data count in the
// compromise, and how cautious the reading of few rallies is. The priority weights and the phase
// weighting stay with the requests (storage/tactics.ts), where they have always been.

import { DEFAULT_CRITERIA_WEIGHTS, type CriteriaWeights } from '../core/combined/combine';
import type { Prudence } from '../core/stats/profile';
import { readSetting, writeSetting } from './db';

const KEY = 'weights';

export interface WeightSettings { criteria: CriteriaWeights; prudence: Prudence }

export const defaultWeightSettings = (): WeightSettings => ({ criteria: { ...DEFAULT_CRITERIA_WEIGHTS }, prudence: 'medium' });

const step = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 5 ? v : fallback);

export function sanitizeWeights(raw: unknown): WeightSettings {
  const base = defaultWeightSettings();
  if (typeof raw !== 'object' || raw === null) return base;
  const r = raw as Record<string, unknown>;
  const c = typeof r.criteria === 'object' && r.criteria !== null ? (r.criteria as Record<string, unknown>) : {};
  return {
    criteria: { tactics: step(c.tactics, base.criteria.tactics), stats: step(c.stats, base.criteria.stats) },
    prudence: r.prudence === 'low' || r.prudence === 'high' ? r.prudence : 'medium',
  };
}

export const loadWeights = async (): Promise<WeightSettings> => sanitizeWeights(await readSetting<unknown>(KEY).catch(() => null));
export const saveWeights = (w: WeightSettings): Promise<boolean> => writeSetting(KEY, w);
