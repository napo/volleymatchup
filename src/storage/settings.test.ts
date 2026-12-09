// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { DB_NAME, closeDatabase, writeSetting } from './db';
import { defaultSettings, loadSettings, sanitizeSettings, saveSettings } from './settings';

afterEach(async () => {
  await closeDatabase();
  indexedDB.deleteDatabase(DB_NAME);
});

describe('settings persistence', () => {
  it('starts from the defaults when nothing is stored', async () => {
    expect(await loadSettings()).toEqual(defaultSettings());
  });

  it('keeps the wheel state and the coach ratings between sessions', async () => {
    const settings = { ...defaultSettings(), wheel: { ra0: 3 as const, rb0: 5 as const, aServesFirst: false }, ratings: { ...defaultSettings().ratings, ATT3_ATT2: 'good' as const } };
    expect(await saveSettings(settings)).toBe(true);
    await closeDatabase();
    expect(await loadSettings()).toEqual(settings);
  });

  it('never crashes on a damaged or older stored value', async () => {
    await writeSetting('settings', { language: 'xx', theme: 7, wheel: { ra0: 99, rb0: 'a' }, ratings: { ATT2_ATT2: 'great' } });
    expect(await loadSettings()).toEqual(defaultSettings());
    expect(sanitizeSettings(undefined)).toEqual(defaultSettings());
  });
});

describe('default language', () => {
  it('takes the first supported browser language and falls back to English', async () => {
    const { pickLanguage } = await import('./settings');
    expect(pickLanguage(['it-IT', 'en'])).toBe('it');
    expect(pickLanguage(['fr-FR', 'it'])).toBe('it');
    expect(pickLanguage(['fr-FR', 'de'])).toBe('en');
    expect(pickLanguage(['EN-us'])).toBe('en');
    expect(pickLanguage([])).toBe('en');
  });
});
