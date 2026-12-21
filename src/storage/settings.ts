// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// The settings of the app and the work in progress, with their defaults and a validation of what
// is read back (a stored value of an older or damaged version never crashes the app).

import type { MatchupStart } from '../core/clash/phases';
import { ROTATION_INDEXES } from '../core/rotation/types';
import type { RotationIndex } from '../core/rotation/types';
import type { Language } from '../i18n/messages';
import { LANGUAGES } from '../i18n/messages';
import type { PaletteName } from '../render/wheel/palette';
import { readSetting, writeSetting } from './db';

export type Theme = 'system' | 'light' | 'dark' | 'contrast';
export type TextSize = 'normal' | 'large' | 'xlarge';

export interface Settings {
  language: Language;
  theme: Theme;
  textSize: TextSize;
  /** No animations: starts from what the system asks for, then the user's choice. */
  still: boolean;
  palette: PaletteName;
  wheel: MatchupStart;
  /** The wheel shows, phase by phase, the advantage or disadvantage estimated from the data of the two teams. */
  dataEdges: boolean;
}

/** First browser language that MatchUp supports; English when none is set or none is supported. */
export function pickLanguage(preferred: readonly string[]): Language {
  for (const tag of preferred) {
    const base = tag.toLowerCase().split('-')[0];
    const found = LANGUAGES.find((l) => l === base);
    if (found) return found;
  }
  return 'en';
}

const defaultLanguage = (): Language =>
  typeof navigator === 'undefined' ? 'en' : pickLanguage([...(navigator.language ? [navigator.language] : []), ...(navigator.languages ?? [])]);

export const defaultSettings = (): Settings => ({
  language: defaultLanguage(),
  theme: 'system',
  textSize: 'normal',
  still: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
  palette: 'neutral',
  wheel: { ra0: 0, rb0: 0, aServesFirst: true },
  dataEdges: false,
});

const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
const rotation = (value: unknown, fallback: RotationIndex): RotationIndex =>
  typeof value === 'number' && (ROTATION_INDEXES as readonly number[]).includes(value) ? (value as RotationIndex) : fallback;

/** Takes anything that was stored and returns valid settings. */
export function sanitizeSettings(raw: Partial<Record<keyof Settings, unknown>> | undefined): Settings {
  const d = defaultSettings();
  const r = raw ?? {};
  const wheel = (r.wheel ?? {}) as Record<string, unknown>;
  return {
    language: oneOf(r.language, LANGUAGES, d.language),
    theme: oneOf(r.theme, ['system', 'light', 'dark', 'contrast'] as const, d.theme),
    textSize: oneOf(r.textSize, ['normal', 'large', 'xlarge'] as const, d.textSize),
    still: typeof r.still === 'boolean' ? r.still : d.still,
    palette: oneOf(r.palette, ['neutral', 'classic', 'mono'] as const, d.palette),
    wheel: { ra0: rotation(wheel.ra0, d.wheel.ra0), rb0: rotation(wheel.rb0, d.wheel.rb0), aServesFirst: typeof wheel.aServesFirst === 'boolean' ? wheel.aServesFirst : d.wheel.aServesFirst },
    dataEdges: typeof r.dataEdges === 'boolean' ? r.dataEdges : d.dataEdges,
  };
}

const KEY = 'settings';

export async function loadSettings(): Promise<Settings> {
  return sanitizeSettings(await readSetting<Partial<Record<keyof Settings, unknown>>>(KEY));
}

export const saveSettings = (settings: Settings): Promise<boolean> => writeSetting(KEY, settings);
