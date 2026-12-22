// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { defaultWeightSettings, sanitizeWeights } from './weights';

describe('sanitizeWeights', () => {
  it('gives the defaults for anything unreadable', () => {
    expect(sanitizeWeights(null)).toEqual(defaultWeightSettings());
    expect(sanitizeWeights('x')).toEqual({ criteria: { tactics: 1, stats: 1 }, prudence: 'medium' });
  });
  it('keeps valid values and replaces the others one by one', () => {
    expect(sanitizeWeights({ criteria: { tactics: 0, stats: 4 }, prudence: 'high' })).toEqual({ criteria: { tactics: 0, stats: 4 }, prudence: 'high' });
    expect(sanitizeWeights({ criteria: { tactics: 9, stats: 1.5 }, prudence: 'extreme' })).toEqual(defaultWeightSettings());
  });
});
