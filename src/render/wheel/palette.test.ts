// SPDX-FileCopyrightText: 2026 Maurizio Napolitano <maurizio.napolitano@gmail.com>
// SPDX-License-Identifier: AGPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { VISIONS, closestPair, contrast, deltaE, over } from './color-check';
import { PALETTES } from './palette';

// The thresholds below are the measured claims of docs/colors.md: if a colour changes, the test says whether they still hold.
const EDGE_ALPHA = 0.45; // opacity of the tint of a phase in scene.ts (0.35 for "even")

describe('colour measures', () => {
  it('match known values', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(deltaE('#ff0000', '#00ff00', 'normal')).toBeGreaterThan(100);
    // red and green collapse with deuteranopia much more than with normal vision
    expect(deltaE('#ff0000', '#00ff00', 'deuteranopia')).toBeLessThan(deltaE('#ff0000', '#00ff00', 'normal') / 2);
  });
});

describe('evaluation scale of the data (colour palettes)', () => {
  for (const name of ['neutral', 'classic'] as const) {
    const p = PALETTES[name];
    const steps = [p.edge.strongAdvantage, p.edge.advantage, p.edge.even, p.edge.disadvantage, p.edge.strongDisadvantage];
    it(`${name}: the five steps stay apart with every kind of colour vision (CIE76 at least 15)`, () => {
      for (const v of VISIONS) expect(closestPair(steps, v).d, v).toBeGreaterThanOrEqual(15);
    });
    it(`${name}: no pure green or red`, () => {
      expect(steps.map((c) => c.toLowerCase())).not.toContain('#00ff00');
      expect(steps.map((c) => c.toLowerCase())).not.toContain('#ff0000');
    });
    it(`${name}: the text on a tinted phase keeps a contrast of 4.5, on white and on every rotation colour`, () => {
      for (const step of steps) for (const under of [p.receive, ...p.rotation]) expect(contrast(p.ink, over(step, under, EDGE_ALPHA))).toBeGreaterThanOrEqual(4.5);
    });
    it(`${name}: the signs (++ + = - --) are readable on white (4.5)`, () => {
      for (const ink of Object.values(p.edgeInk)) expect(contrast(ink, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    });
  }
});

describe('rotation colours', () => {
  it('neutral: the six rotations and the receive slice differ with normal vision and stay apart with each deficiency', () => {
    const c = [...PALETTES.neutral.rotation, PALETTES.neutral.receive];
    expect(closestPair(c, 'normal').d).toBeGreaterThanOrEqual(10);
    for (const v of VISIONS) expect(closestPair(c, v).d, v).toBeGreaterThanOrEqual(5);
  });
  it('the text of a slice is readable on every rotation colour of every palette (4.5)', () => {
    for (const p of Object.values(PALETTES)) for (const c of [...p.rotation, p.receive]) expect(contrast(p.ink, c)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('black and white print', () => {
  const p = PALETTES.mono;
  const steps = Object.values(p.edge);
  it('the steps of grey stay apart (CIE76 at least 10)', () => {
    expect(closestPair(steps, 'normal').d).toBeGreaterThanOrEqual(10);
  });
  it('the text of a tinted phase stays readable (4.5)', () => {
    for (const step of steps) for (const under of [p.receive, ...p.rotation]) expect(contrast(p.ink, over(step, under, EDGE_ALPHA))).toBeGreaterThanOrEqual(4.5);
  });
});
