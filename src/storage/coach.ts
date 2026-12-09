// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// Coach profiles and the history of decisions, kept on the device in the local settings store.

import { sanitizeHistory, sanitizeProfiles, type CoachProfile, type DecisionRecord } from '../core/coach/coach';
import { readSetting, writeSetting } from './db';

const PROFILES = 'coach.profiles', HISTORY = 'coach.history', ACTIVE = 'coach.active';

export interface CoachData { profiles: CoachProfile[]; history: DecisionRecord[]; active: string }

export async function loadCoach(): Promise<CoachData> {
  const [p, h, a] = await Promise.all([readSetting<unknown>(PROFILES), readSetting<unknown>(HISTORY), readSetting<unknown>(ACTIVE)]);
  return { profiles: sanitizeProfiles(p), history: sanitizeHistory(h), active: typeof a === 'string' ? a : '' };
}
export const saveProfiles = (p: CoachProfile[]): Promise<boolean> => writeSetting(PROFILES, p);
export const saveHistory = (h: DecisionRecord[]): Promise<boolean> => writeSetting(HISTORY, h);
export const saveActive = (id: string): Promise<boolean> => writeSetting(ACTIVE, id);
