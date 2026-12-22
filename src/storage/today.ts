// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { sanitizeToday, type TodayMatch } from '../core/match/today';
import { readSetting, writeSetting } from './db';

/** The match being played today: one at a time, kept on the device (and in the cloud copy when sync is on). */
export const TODAY_KEY = 'today.match';

export const loadToday = async (): Promise<TodayMatch | null> => sanitizeToday(await readSetting<unknown>(TODAY_KEY));
export const saveToday = (match: TodayMatch | null): Promise<boolean> => writeSetting(TODAY_KEY, match);
