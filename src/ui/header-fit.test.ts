// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { fitCount } from './header-fit';

describe('fitCount', () => {
  const w = [100, 100, 100, 100];
  it('keeps everything visible, with no hamburger, when all the entries fit', () => {
    expect(fitCount(w, 430, 10, 50, 8)).toBe(4);
    expect(fitCount(w, 1000, 10, 50, 8)).toBe(4);
  });
  it('moves the last entries to the hamburger when they do not fit, leaving room for its button', () => {
    // 4 entries need 430; with 429 they do not fit, so the hamburger (50 + 8) takes room: 371 is left, and 3 entries need 320
    expect(fitCount(w, 429, 10, 50, 8)).toBe(3);
    expect(fitCount(w, 300, 10, 50, 8)).toBe(2);
    expect(fitCount(w, 150, 10, 50, 8)).toBe(0);
  });
  it('shows nothing but the hamburger when there is no room at all', () => {
    expect(fitCount(w, 0, 10, 50, 8)).toBe(0);
    expect(fitCount([], 0, 10, 50, 8)).toBe(0);
  });
  it('never splits an entry: a wide entry stops the list even if a later one is narrow', () => {
    expect(fitCount([100, 300, 40], 350, 10, 50, 8)).toBe(1);
  });
});
