// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { hashForSection, sectionFromHash } from './nav';

describe('section hash', () => {
  it('round-trips every section', () => {
    expect(sectionFromHash(hashForSection('stats'))).toBe('stats');
    expect(sectionFromHash('#/wheel')).toBe('wheel');
  });

  it('ignores in-page anchors and unknown names', () => {
    expect(sectionFromHash('#wheel-side')).toBeNull();
    expect(sectionFromHash('#/nope')).toBeNull();
    expect(sectionFromHash('')).toBeNull();
  });
});
