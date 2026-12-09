// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { DICTIONARIES, en, it as itMessages, translator } from './messages';

const placeholders = (value: string) => [...value.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('messages', () => {
  it('English has every Italian key and the same placeholders', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(itMessages).sort());
    for (const key of Object.keys(itMessages) as Array<keyof typeof itMessages>) {
      expect(placeholders(en[key]), key).toEqual(placeholders(itMessages[key]));
    }
  });

  it('has no empty text and no em dash', () => {
    for (const dictionary of Object.values(DICTIONARIES)) {
      for (const [key, value] of Object.entries(dictionary)) { expect(value.length, key).toBeGreaterThan(0); expect(value, key).not.toContain('\u2014'); }
    }
  });

  it('fills placeholders', () => {
    expect(translator('en')('phaseCounter', { n: 3, total: 12 })).toBe('Phase 3 of 12');
  });
});
