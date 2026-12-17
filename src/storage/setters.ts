// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The setters of each team, remembered between the scoresheets read (see core/stats/setters.ts).

import type { KnownSetters } from '../core/stats/setters';
import { readSetting, writeSetting } from './db';

const KEY = 'knownSetters';
export type KnownSettersByTeam = Record<string, KnownSetters>;

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

export async function loadKnownSetters(): Promise<KnownSettersByTeam> {
  const raw = await readSetting<unknown>(KEY);
  const out: KnownSettersByTeam = {};
  if (raw && typeof raw === 'object') for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v && typeof v === 'object') out[id] = { players: strings((v as KnownSetters).players), setters: strings((v as KnownSetters).setters) };
  }
  return out;
}

export async function saveKnownSetters(teamId: string, known: KnownSetters): Promise<void> {
  await writeSetting(KEY, { ...(await loadKnownSetters()), [teamId]: known });
}
